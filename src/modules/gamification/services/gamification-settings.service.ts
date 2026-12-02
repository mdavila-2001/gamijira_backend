import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  DEFAULT_GAMIFICATION_SETTINGS,
  GamificationSettings,
} from '../interfaces/gamification-settings.interface.js';

interface SettingsRow {
  streakBonusPerDay: string;
  maxStreakDays: number;
  levelFactor: string;
  coinRate: string;
  dailyCoinCap: number;
  minTaskAgeMinutes: number;
  bossReward: number;
}

@Injectable()
export class GamificationSettingsService {
  constructor(private readonly dataSource: DataSource) {}

  async get(): Promise<GamificationSettings> {
    const existing = await this.select();
    if (existing.length > 0) {
      return this.map(existing[0]);
    }

    await this.dataSource.query(
      `
      INSERT INTO gamification_settings
        (id, streak_bonus_per_day, max_streak_days, level_factor,
         coin_rate, daily_coin_cap, min_task_age_minutes, boss_reward)
      VALUES (1, $1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING;
      `,
      [
        DEFAULT_GAMIFICATION_SETTINGS.streakBonusPerDay,
        DEFAULT_GAMIFICATION_SETTINGS.maxStreakDays,
        DEFAULT_GAMIFICATION_SETTINGS.levelFactor,
        DEFAULT_GAMIFICATION_SETTINGS.coinRate,
        DEFAULT_GAMIFICATION_SETTINGS.dailyCoinCap,
        DEFAULT_GAMIFICATION_SETTINGS.minTaskAgeMinutes,
        DEFAULT_GAMIFICATION_SETTINGS.bossReward,
      ],
    );

    const [created] = await this.select();
    return this.map(created);
  }

  async update(settings: GamificationSettings, adminId: string): Promise<GamificationSettings> {
    const previous = await this.get();

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `
        UPDATE gamification_settings
        SET streak_bonus_per_day = $1, max_streak_days = $2, level_factor = $3,
            coin_rate = $4, daily_coin_cap = $5, min_task_age_minutes = $6, boss_reward = $7,
            updated_by = $8, updated_at = now()
        WHERE id = 1;
        `,
        [
          settings.streakBonusPerDay,
          settings.maxStreakDays,
          settings.levelFactor,
          settings.coinRate,
          settings.dailyCoinCap,
          settings.minTaskAgeMinutes,
          settings.bossReward,
          adminId,
        ],
      );

      if (settings.levelFactor !== previous.levelFactor) {
        await manager.query(
          `
          UPDATE users
          SET current_level = CASE
            WHEN total_xp <= 0 THEN 1
            ELSE floor($1::double precision * sqrt(total_xp::double precision))::int + 1
          END;
          `,
          [settings.levelFactor],
        );
      }
    });

    return this.get();
  }

  private async select(): Promise<SettingsRow[]> {
    return (await this.dataSource.query(
      `
      SELECT streak_bonus_per_day AS "streakBonusPerDay",
             max_streak_days AS "maxStreakDays",
             level_factor AS "levelFactor",
             coin_rate AS "coinRate",
             daily_coin_cap AS "dailyCoinCap",
             min_task_age_minutes AS "minTaskAgeMinutes",
             boss_reward AS "bossReward"
      FROM gamification_settings
      WHERE id = 1;
      `,
    )) as SettingsRow[];
  }

  private map(row: SettingsRow): GamificationSettings {
    return {
      streakBonusPerDay: Number(row.streakBonusPerDay),
      maxStreakDays: Number(row.maxStreakDays),
      levelFactor: Number(row.levelFactor),
      coinRate: Number(row.coinRate),
      dailyCoinCap: Number(row.dailyCoinCap),
      minTaskAgeMinutes: Number(row.minTaskAgeMinutes),
      bossReward: Number(row.bossReward),
    };
  }
}
