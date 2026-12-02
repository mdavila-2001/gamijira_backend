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

export enum FocusStatus {
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  ABANDONED = 'ABANDONED',
}

/** Un bloque de enfoque cronometrado. Solo puede haber uno activo por usuario (índice parcial único). */
@Entity({ name: 'focus_sessions' })
@Index('uq_focus_one_active_per_user', ['userId'], { unique: true, where: `"status" = 'ACTIVE'` })
@Check('chk_focus_minutes_range', '"planned_minutes" BETWEEN 5 AND 90')
@Check('chk_focus_reward_nonneg', '"reward_coins" >= 0')
export class FocusSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'planned_minutes', type: 'int' })
  plannedMinutes: number;

  @Column({ type: 'enum', enum: FocusStatus, enumName: 'focus_status', default: FocusStatus.ACTIVE })
  status: FocusStatus;

  @CreateDateColumn({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @Column({ name: 'reward_coins', type: 'int', default: 0 })
  rewardCoins: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;
}
