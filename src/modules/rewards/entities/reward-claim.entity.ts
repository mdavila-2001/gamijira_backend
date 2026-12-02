import {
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

export enum RewardKind {
  BOSS_WEEK = 'BOSS_WEEK',
  QUEST_DAY = 'QUEST_DAY',
}

/**
 * Un cobro de recompensa. La restricción única (usuario, tipo, clave) es lo que impide
 * cobrar dos veces el mismo cofre o la misma misión, aunque lleguen dos peticiones a la vez.
 */
@Entity({ name: 'reward_claims' })
@Unique('uq_reward_claim', ['userId', 'kind', 'referenceKey'])
export class RewardClaim {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'enum', enum: RewardKind, enumName: 'reward_kind' })
  kind: RewardKind;

  /** `<proyecto>:<lunes de la semana>` para el Boss, `<misión>:<día UTC>` para las misiones. */
  @Column({ name: 'reference_key', type: 'varchar', length: 80 })
  referenceKey: string;

  @CreateDateColumn({ name: 'claimed_at', type: 'timestamptz' })
  claimedAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;
}
