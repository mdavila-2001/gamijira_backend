import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Tabla de una sola fila (id = 1) con las reglas de gamificación vigentes. */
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

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
