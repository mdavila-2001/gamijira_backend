import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';

export enum ShopCategory {
  CONSUMABLE = 'CONSUMABLE',
  PALETTE = 'PALETTE',
  TITLE = 'TITLE',
  /** Accesorios del avatar: se equipan de a uno por tipo. */
  HEADGEAR = 'HEADGEAR',
  EYEWEAR = 'EYEWEAR',
  FRAME = 'FRAME',
  /** Recompensa real definida por el propio usuario (ver `ShopScope.USER_CUSTOM`). */
  CUSTOM = 'CUSTOM',
}

export enum ShopScope {
  SYSTEM = 'SYSTEM',
  USER_CUSTOM = 'USER_CUSTOM',
}

/** Catálogo de la tienda. Los artículos del sistema se cargan de forma idempotente por `code`. */
@Entity({ name: 'shop_items' })
@Unique('uq_shop_item_code', ['code'])
@Check('chk_shop_item_price_positive', '"price" > 0')
@Check('chk_shop_item_stock_positive', '"max_stock" > 0')
@Check(
  'chk_shop_item_scope_owner',
  `("scope" = 'SYSTEM' AND "owner_user_id" IS NULL AND "code" IS NOT NULL) OR ("scope" = 'USER_CUSTOM' AND "owner_user_id" IS NOT NULL)`,
)
@Index('idx_shop_item_owner_active', ['ownerUserId'], { where: `"scope" = 'USER_CUSTOM' AND "is_active"` })
export class ShopItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Identificador estable de los artículos del sistema; las recompensas propias no tienen. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  code: string | null;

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

  @Column({ type: 'enum', enum: ShopScope, enumName: 'shop_scope', default: ShopScope.SYSTEM })
  scope: ShopScope;

  /** Dueño de una recompensa propia: solo él la ve, la canjea o la borra. */
  @Column({ name: 'owner_user_id', type: 'uuid', nullable: true })
  ownerUserId: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'owner_user_id' })
  owner?: Relation<User | null>;
}
