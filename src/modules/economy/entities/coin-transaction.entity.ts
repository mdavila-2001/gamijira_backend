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
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';

export enum CoinTransactionType {
  EARN_TASK = 'EARN_TASK',
  EARN_QUEST = 'EARN_QUEST',
  EARN_BOSS = 'EARN_BOSS',
  EARN_FOCUS = 'EARN_FOCUS',
  SPEND_SHOP = 'SPEND_SHOP',
  /** Apuesta de un pacto de enfoque (negativo) y su pago (positivo). No cuentan para el tope diario. */
  CONTRACT_STAKE = 'CONTRACT_STAKE',
  CONTRACT_PAYOUT = 'CONTRACT_PAYOUT',
  ADMIN_ADJUST = 'ADMIN_ADJUST',
}

/**
 * Libro contable inmutable: cada variación del saldo de monedas es una fila.
 * Nunca se actualiza ni se borra; el saldo de `users.coin_balance` es su suma.
 */
@Entity({ name: 'coin_transactions' })
@Index('idx_coin_tx_user_created', ['userId', 'createdAt'])
@Check('chk_coin_tx_amount_nonzero', '"amount" <> 0')
@Check('chk_coin_tx_balance_nonneg', '"balance_after" >= 0')
export class CoinTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** Positivo al ganar, negativo al gastar. */
  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'enum', enum: CoinTransactionType, enumName: 'coin_transaction_type' })
  type: CoinTransactionType;

  /** Qué originó el movimiento (ocurrencia completada, compra, misión…). */
  @Column({ name: 'reference_id', type: 'uuid', nullable: true })
  referenceId: string | null;

  @Column({ name: 'balance_after', type: 'int' })
  balanceAfter: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  /** Sin usuario no hay saldo que explicar: al borrar un usuario se borra su historial (igual que `xp_adjustments`). */
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;
}
