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

export enum ContractStatus {
  ACTIVE = 'ACTIVE',
  WON = 'WON',
  LOST = 'LOST',
}

/**
 * Pacto de enfoque diario: el usuario apuesta monedas a cumplir N tareas hoy. Máximo uno por día
 * (`UNIQUE(user_id, contract_date)`). Se liquida de forma perezosa: no hay cron, el estado se
 * resuelve al consultarlo o reclamarlo.
 */
@Entity({ name: 'commitment_contracts' })
@Unique('uq_contract_user_day', ['userId', 'contractDate'])
@Check('chk_contract_stake_positive', '"stake_coins" > 0')
@Check('chk_contract_payout_gt_stake', '"payout_coins" > "stake_coins"')
@Check('chk_contract_target_positive', '"target_completions" > 0')
export class CommitmentContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** Día UTC al que pertenece el pacto. */
  @Column({ name: 'contract_date', type: 'date' })
  contractDate: string;

  @Column({ name: 'stake_coins', type: 'int' })
  stakeCoins: number;

  @Column({ name: 'payout_coins', type: 'int' })
  payoutCoins: number;

  @Column({ name: 'target_completions', type: 'int' })
  targetCompletions: number;

  @Column({ type: 'enum', enum: ContractStatus, enumName: 'contract_status', default: ContractStatus.ACTIVE })
  status: ContractStatus;

  @Column({ name: 'settled_at', type: 'timestamptz', nullable: true })
  settledAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;
}
