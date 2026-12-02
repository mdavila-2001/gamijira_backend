import { ShopCategory } from './entities/shop-item.entity.js';

export interface PurchasableItem {
  category: ShopCategory;
  price: number;
  minLevel: number;
  maxStock: number;
  isActive: boolean;
}

export type PurchaseDenial = 'INACTIVE' | 'LEVEL_TOO_LOW' | 'INSUFFICIENT_COINS' | 'ALREADY_OWNED' | 'STOCK_FULL';

export type PurchaseDecision = { ok: true } | { ok: false; reason: PurchaseDenial };

export interface PurchaseInput {
  item: PurchasableItem;
  coinBalance: number;
  level: number;
  ownedQuantity: number;
}

/**
 * Regla pura de compra. El orden importa: primero lo que el jugador no puede cambiar
 * (artículo retirado, nivel) y al final el saldo, para que el mensaje sea el más útil.
 */
export const canPurchase = ({ item, coinBalance, level, ownedQuantity }: PurchaseInput): PurchaseDecision => {
  if (!item.isActive) return { ok: false, reason: 'INACTIVE' };
  if (level < item.minLevel) return { ok: false, reason: 'LEVEL_TOO_LOW' };
  if (item.category !== ShopCategory.CONSUMABLE && ownedQuantity > 0) return { ok: false, reason: 'ALREADY_OWNED' };
  if (ownedQuantity >= item.maxStock) return { ok: false, reason: 'STOCK_FULL' };
  if (coinBalance < item.price) return { ok: false, reason: 'INSUFFICIENT_COINS' };
  return { ok: true };
};

export const PURCHASE_DENIAL_MESSAGES: Readonly<Record<PurchaseDenial, string>> = {
  INACTIVE: 'Este artículo ya no está disponible.',
  LEVEL_TOO_LOW: 'Aún no tienes el nivel necesario para este artículo.',
  INSUFFICIENT_COINS: 'No tienes monedas suficientes para esta compra.',
  ALREADY_OWNED: 'Ya tienes este artículo.',
  STOCK_FULL: 'Ya tienes el máximo de unidades de este artículo.',
};

/** Solo los cosméticos se equipan; los consumibles se gastan solos. */
export const isEquippable = (category: ShopCategory): boolean => category !== ShopCategory.CONSUMABLE;
