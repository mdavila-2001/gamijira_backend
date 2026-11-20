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
}

@Injectable()
export class GamificationSettingsService {
  constructor(private readonly dataSource: DataSource) {}

  /** Devuelve las reglas vigentes; si aún no existen, crea la fila con los valores originales. */
  async get(): Promise<GamificationSettings> {
    const existing = await this.select();
    if (existing.length > 0) {
      return this.map(existing[0]);
    }

    await this.dataSource.query(
      `
      INSERT INTO gamification_settings (id, streak_bonus_per_day, max_streak_days, level_factor)
      VALUES (1, $1, $2, $3)
      ON CONFLICT (id) DO NOTHING;
      `,
      [
        DEFAULT_GAMIFICATION_SETTINGS.streakBonusPerDay,
        DEFAULT_GAMIFICATION_SETTINGS.maxStreakDays,
        DEFAULT_GAMIFICATION_SETTINGS.levelFactor,
      ],
    );

    const [created] = await this.select();
    return this.map(created);
  }

  /**
   * Guarda las nuevas reglas. Si cambia la curva de niveles, recalcula el nivel de todos
   * los usuarios con su XP actual (el XP no se modifica).
   */
  async update(settings: GamificationSettings, adminId: string): Promise<GamificationSettings> {
    const previous = await this.get();

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `
        UPDATE gamification_settings
        SET streak_bonus_per_day = $1, max_streak_days = $2, level_factor = $3,
            updated_by = $4, updated_at = now()
        WHERE id = 1;
        `,
        [settings.streakBonusPerDay, settings.maxStreakDays, settings.levelFactor, adminId],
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
             level_factor AS "levelFactor"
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
    };
  }
}
