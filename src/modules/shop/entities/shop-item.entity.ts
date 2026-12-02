import { Check, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

export enum ShopCategory {
  CONSUMABLE = 'CONSUMABLE',
  PALETTE = 'PALETTE',
  TITLE = 'TITLE',
}

/** Catálogo de la tienda. Los artículos del sistema se cargan de forma idempotente por `code`. */
@Entity({ name: 'shop_items' })
@Unique('uq_shop_item_code', ['code'])
@Check('chk_shop_item_price_positive', '"price" > 0')
@Check('chk_shop_item_stock_positive', '"max_stock" > 0')
export class ShopItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'varchar', length: 200, default: '' })
  description: string;

  @Column({ type: 'enum', enum: ShopCategory, enumName: 'shop_category' })
  category: ShopCategory;

  @Column({ type: 'int' })
  price: number;

  @Column({ name: 'min_level', type: 'int', default: 1 })
  minLevel: number;

  /** Cuántas unidades se pueden tener a la vez (los cosméticos son únicos: 1). */
  @Column({ name: 'max_stock', type: 'int', default: 1 })
  maxStock: number;

  /** Clave de efecto: nombre de la paleta (`data-palette`) o código del consumible. */
  @Column({ name: 'effect_key', type: 'varchar', length: 40 })
  effectKey: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
