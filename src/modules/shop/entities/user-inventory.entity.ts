import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { ShopItem } from './shop-item.entity.js';

/** Lo que cada usuario posee. Una fila por (usuario, artículo); los consumibles acumulan `quantity`. */
@Entity({ name: 'user_inventory' })
@Unique('uq_inventory_user_item', ['userId', 'itemId'])
@Check('chk_inventory_quantity_nonneg', '"quantity" >= 0')
export class UserInventory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ name: 'is_equipped', type: 'boolean', default: false })
  isEquipped: boolean;

  @CreateDateColumn({ name: 'acquired_at', type: 'timestamptz' })
  acquiredAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;

  @ManyToOne(() => ShopItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'item_id' })
  item?: Relation<ShopItem>;
}
