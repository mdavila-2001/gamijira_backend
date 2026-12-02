import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'gamification_settings' })
export class GamificationSettingsRecord {
  @PrimaryColumn({ type: 'int' })
  id: number;

  @Column({
    name: 'streak_bonus_per_day',
    type: 'numeric',
    precision: 6,
    scale: 4,
    default: 0.05,
  })
  streakBonusPerDay: string;

  @Column({ name: 'max_streak_days', type: 'int', default: 10 })
  maxStreakDays: number;

  @Column({ name: 'level_factor', type: 'numeric', precision: 6, scale: 4, default: 0.1 })
  levelFactor: string;

  @Column({ name: 'coin_rate', type: 'numeric', precision: 6, scale: 4, default: 0.5 })
  coinRate: string;

  @Column({ name: 'daily_coin_cap', type: 'int', default: 200 })
  dailyCoinCap: number;

  @Column({ name: 'min_task_age_minutes', type: 'int', default: 10 })
  minTaskAgeMinutes: number;

  @Column({ name: 'boss_reward', type: 'int', default: 60 })
  bossReward: number;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
