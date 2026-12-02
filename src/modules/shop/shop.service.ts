import { ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { CoinTransactionType } from '../economy/entities/coin-transaction.entity.js';
import { WalletService } from '../economy/wallet.service.js';
import { ShopCategory } from './entities/shop-item.entity.js';
import { SHOP_CATALOG } from './shop.catalog.js';
import { canPurchase, isEquippable, PURCHASE_DENIAL_MESSAGES, PurchaseDenial } from './shop.rules.js';

export interface ShopItemView {
  id: string;
  code: string;
  name: string;
  description: string;
  category: ShopCategory;
  price: number;
  minLevel: number;
  maxStock: number;
  effectKey: string;
}

export interface InventoryEntry {
  itemId: string;
  quantity: number;
  isEquipped: boolean;
}

export interface ShopSnapshot {
  items: ShopItemView[];
  inventory: InventoryEntry[];
}

export interface PurchaseResult {
  coinBalance: number;
  entry: InventoryEntry;
}

export const ITEM_NOT_FOUND_MESSAGE = 'El artículo no existe.';
export const NOT_OWNED_MESSAGE = 'Aún no tienes este artículo.';
export const NOT_EQUIPPABLE_MESSAGE = 'Este artículo no se puede equipar.';

interface ItemRow extends ShopItemView {
  isActive: boolean;
}

@Injectable()
export class ShopService implements OnModuleInit {
  constructor(
    private readonly dataSource: DataSource,
    private readonly wallet: WalletService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedCatalog();
  }

  /** Sincroniza el catálogo del sistema por `code`: idempotente, una sola sentencia. */
  async seedCatalog(): Promise<void> {
    const cols = (key: keyof (typeof SHOP_CATALOG)[number]): unknown[] => SHOP_CATALOG.map((e) => e[key]);
    await this.dataSource.query(
      `
      INSERT INTO shop_items (code, name, description, category, price, min_level, max_stock, effect_key)
      SELECT t.code, t.name, t.description, t.category::shop_category, t.price, t.min_level, t.max_stock, t.effect_key
      FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::int[], $6::int[], $7::int[], $8::text[])
        AS t(code, name, description, category, price, min_level, max_stock, effect_key)
      ON CONFLICT (code) DO UPDATE SET
        name = EXCLUDED.name, description = EXCLUDED.description, category = EXCLUDED.category,
        price = EXCLUDED.price, min_level = EXCLUDED.min_level, max_stock = EXCLUDED.max_stock,
        effect_key = EXCLUDED.effect_key;
      `,
      [cols('code'), cols('name'), cols('description'), cols('category'), cols('price'), cols('minLevel'), cols('maxStock'), cols('effectKey')],
    );
  }

  async getShop(userId: string): Promise<ShopSnapshot> {
    const [items, inventory] = await Promise.all([
      this.dataSource.query(
        `SELECT id, code, name, description, category, price, min_level AS "minLevel", max_stock AS "maxStock", effect_key AS "effectKey"
         FROM shop_items WHERE is_active ORDER BY category, price, name;`,
      ) as Promise<ShopItemView[]>,
      this.dataSource.query(
        `SELECT item_id AS "itemId", quantity, is_equipped AS "isEquipped" FROM user_inventory WHERE user_id = $1 AND quantity > 0;`,
        [userId],
      ) as Promise<InventoryEntry[]>,
    ]);
    return { items, inventory };
  }

  async purchase(userId: string, itemId: string): Promise<PurchaseResult> {
    return this.dataSource.transaction(async (manager) => {
      // Bloquea al usuario: dos compras a la vez se atienden una tras otra.
      const users = (await manager.query(
        `SELECT coin_balance AS "coinBalance", current_level AS "level" FROM users WHERE id = $1 FOR UPDATE;`,
        [userId],
      )) as { coinBalance: number; level: number }[];
      const user = users[0];
      if (!user) throw new NotFoundException('Usuario no encontrado.');

      const item = await this.findItem(manager, itemId);
      const owned = await this.ownedQuantity(manager, userId, itemId);
      const decision = canPurchase({
        item: { ...item, isActive: item.isActive },
        coinBalance: user.coinBalance,
        level: user.level,
        ownedQuantity: owned,
      });
      if (!decision.ok) throw this.denial(decision.reason);

      const coinBalance = await this.wallet.debit(manager, userId, item.price, CoinTransactionType.SPEND_SHOP, item.id);
      const rows = (await manager.query(
        `
        INSERT INTO user_inventory (user_id, item_id, quantity)
        VALUES ($1, $2, 1)
        ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = user_inventory.quantity + 1
        RETURNING item_id AS "itemId", quantity, is_equipped AS "isEquipped";
        `,
        [userId, itemId],
      )) as InventoryEntry[];
      return { coinBalance, entry: rows[0] };
    });
  }

  /** Equipa (o desequipa) un cosmético. Solo uno por categoría: equipar uno libera el anterior. */
  async setEquipped(userId: string, itemId: string, equipped: boolean): Promise<InventoryEntry[]> {
    return this.dataSource.transaction(async (manager) => {
      const item = await this.findItem(manager, itemId);
      if (!isEquippable(item.category)) throw new ConflictException(NOT_EQUIPPABLE_MESSAGE);
      if ((await this.ownedQuantity(manager, userId, itemId)) < 1) throw new ForbiddenException(NOT_OWNED_MESSAGE);

      if (equipped) {
        await manager.query(
          `UPDATE user_inventory SET is_equipped = false
           WHERE user_id = $1 AND is_equipped AND item_id IN (SELECT id FROM shop_items WHERE category = $2);`,
          [userId, item.category],
        );
      }
      await manager.query(`UPDATE user_inventory SET is_equipped = $3 WHERE user_id = $1 AND item_id = $2;`, [userId, itemId, equipped]);
      return (await manager.query(
        `SELECT item_id AS "itemId", quantity, is_equipped AS "isEquipped" FROM user_inventory WHERE user_id = $1 AND quantity > 0;`,
        [userId],
      )) as InventoryEntry[];
    });
  }

  private async findItem(manager: EntityManager, itemId: string): Promise<ItemRow> {
    const rows = (await manager.query(
      `SELECT id, code, name, description, category, price, min_level AS "minLevel", max_stock AS "maxStock",
              effect_key AS "effectKey", is_active AS "isActive"
       FROM shop_items WHERE id = $1;`,
      [itemId],
    )) as ItemRow[];
    if (!rows[0]) throw new NotFoundException(ITEM_NOT_FOUND_MESSAGE);
    return rows[0];
  }

  private async ownedQuantity(manager: EntityManager, userId: string, itemId: string): Promise<number> {
    const rows = (await manager.query(`SELECT quantity FROM user_inventory WHERE user_id = $1 AND item_id = $2;`, [userId, itemId])) as {
      quantity: number;
    }[];
    return Number(rows[0]?.quantity ?? 0);
  }

  private denial(reason: PurchaseDenial): Error {
    const message = PURCHASE_DENIAL_MESSAGES[reason];
    return reason === 'LEVEL_TOO_LOW' ? new ForbiddenException(message) : new ConflictException(message);
  }
}
