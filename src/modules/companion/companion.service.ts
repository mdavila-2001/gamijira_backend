import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CoinTransactionType } from '../economy/entities/coin-transaction.entity.js';
import { WalletService } from '../economy/wallet.service.js';
import { GamificationSettingsService } from '../gamification/services/gamification-settings.service.js';
import { CompanionMood, companionMood, STAGNANT_AFTER_HOURS, streakProtected } from './companion.rules.js';
import { REST_DAY_CODE } from '../shop/shop.catalog.js';
import { checkFocusCompletion, focusReward, FOCUS_MAX_MINUTES, FOCUS_MIN_MINUTES, isValidFocusMinutes } from './focus.rules.js';

export interface DailyWrapUp {
  completedToday: number;
  xpEarnedToday: number;
  coinsEarnedToday: number;
  streakProtected: boolean;
  restDayAvailableCount: number;
  restDayActiveTomorrow: boolean;
}

export interface CompanionSummary {
  mood: CompanionMood;
  restDayActive: boolean;
  dailyWrapUp: DailyWrapUp;
  completedToday: number;
  pendingToday: number;
  stagnantCount: number;
  activeFocusId: string | null;
}

export interface FocusView {
  id: string;
  plannedMinutes: number;
  status: 'ACTIVE' | 'COMPLETED' | 'ABANDONED';
  startedAt: string;
  endedAt: string | null;
  rewardCoins: number;
}

export interface FocusCompletion {
  session: FocusView;
  coinsEarned: number;
  coinBalance: number;
}

export const REST_DAY_NO_PASS_MESSAGE = 'No tienes pases de descanso. Compra uno en la tienda.';
export const REST_DAY_ALREADY_MESSAGE = 'Ya tienes un descanso programado para mañana.';

export const FOCUS_MINUTES_MESSAGE = `El bloque debe durar entre ${FOCUS_MIN_MINUTES} y ${FOCUS_MAX_MINUTES} minutos, en pasos de 5.`;
export const FOCUS_ALREADY_ACTIVE_MESSAGE = 'Ya tienes un enfoque en curso. Termínalo o abandónalo antes de empezar otro.';
export const FOCUS_NOT_FOUND_MESSAGE = 'El enfoque no existe.';
export const FOCUS_NOT_ACTIVE_MESSAGE = 'Este enfoque ya terminó.';
export const FOCUS_TOO_EARLY_MESSAGE = 'Aún no termina el tiempo del enfoque. Si no puedes seguir, abandónalo.';

const FOCUS_COLUMNS = `id, planned_minutes AS "plannedMinutes", status, started_at AS "startedAt", ended_at AS "endedAt", reward_coins AS "rewardCoins"`;

@Injectable()
export class CompanionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly wallet: WalletService,
    private readonly settings: GamificationSettingsService,
  ) {}

  /** Resumen del día en una sola consulta con `COUNT ... FILTER`: nada de filas en memoria. */
  async getCompanion(userId: string, todayIso: string): Promise<CompanionSummary> {
    const rows = (await this.dataSource.query(
      `
      SELECT
        (COUNT(*) FILTER (WHERE l.status = 'COMPLETED' AND l.completed_at >= $2::date AND l.completed_at < $2::date + 1))::int AS "completedToday",
        (COUNT(*) FILTER (WHERE l.execution_date = $2::date AND l.status IN ('PENDING', 'IN_PROGRESS', 'IN_REVIEW')
                           AND NOT EXISTS (SELECT 1 FROM user_rest_days r WHERE r.user_id = l.user_id AND r.rest_date = l.execution_date)))::int AS "pendingToday",
        (COUNT(*) FILTER (WHERE l.status IN ('IN_PROGRESS', 'IN_REVIEW')
                           AND l.status_changed_at IS NOT NULL
                           AND l.status_changed_at < now() - ($3 || ' hours')::interval))::int AS "stagnantCount"
      FROM activity_logs l
      WHERE l.user_id = $1
        AND (l.execution_date = $2::date OR l.status IN ('IN_PROGRESS', 'IN_REVIEW') OR l.completed_at >= $2::date);
      `,
      [userId, todayIso, String(STAGNANT_AFTER_HOURS)],
    )) as { completedToday: number; pendingToday: number; stagnantCount: number }[];
    const counts = rows[0] ?? { completedToday: 0, pendingToday: 0, stagnantCount: 0 };

    const wrap = await this.wrapUpFacts(userId, todayIso);

    const focus = (await this.dataSource.query(`SELECT id FROM focus_sessions WHERE user_id = $1 AND status = 'ACTIVE' LIMIT 1;`, [userId])) as {
      id: string;
    }[];
    const activeFocusId = focus[0]?.id ?? null;

    return {
      mood: companionMood({ restDayActive: wrap.restDayActive, ...counts, focusActive: activeFocusId !== null }),
      ...counts,
      restDayActive: wrap.restDayActive,
      dailyWrapUp: {
        completedToday: counts.completedToday,
        xpEarnedToday: wrap.xpEarnedToday,
        coinsEarnedToday: wrap.coinsEarnedToday,
        streakProtected: streakProtected({ streak: wrap.streak, completedToday: counts.completedToday, restDayActive: wrap.restDayActive }),
        restDayAvailableCount: wrap.restDayAvailableCount,
        restDayActiveTomorrow: wrap.restDayActiveTomorrow,
      },
      activeFocusId,
    };
  }

  /** XP, monedas, racha y pases del día en una sola consulta con subselects agregados. */
  private async wrapUpFacts(
    userId: string,
    todayIso: string,
  ): Promise<{ xpEarnedToday: number; coinsEarnedToday: number; streak: number; restDayAvailableCount: number; restDayActive: boolean; restDayActiveTomorrow: boolean }> {
    const rows = (await this.dataSource.query(
      `
      SELECT
        u.current_streak AS "streak",
        (u.rest_day_on = $2::date) AS "restDayActive",
        (u.rest_day_on = $2::date + 1) AS "restDayActiveTomorrow",
        COALESCE((SELECT SUM(l.xp_earned) FROM activity_logs l
                  WHERE l.user_id = u.id AND l.status = 'COMPLETED'
                    AND l.completed_at >= $2::date AND l.completed_at < $2::date + 1), 0)::int AS "xpEarnedToday",
        COALESCE((SELECT SUM(t.amount) FROM coin_transactions t
                  WHERE t.user_id = u.id AND t.amount > 0 AND t.type IN ('EARN_TASK', 'EARN_QUEST', 'EARN_BOSS', 'EARN_FOCUS')
                    AND t.created_at >= $2::date AND t.created_at < $2::date + 1), 0)::int AS "coinsEarnedToday",
        COALESCE((SELECT SUM(i.quantity) FROM user_inventory i JOIN shop_items s ON s.id = i.item_id
                  WHERE i.user_id = u.id AND s.code = $3), 0)::int AS "restDayAvailableCount"
      FROM users u WHERE u.id = $1;
      `,
      [userId, todayIso, REST_DAY_CODE],
    )) as {
      streak: number; restDayActive: boolean | null; restDayActiveTomorrow: boolean | null;
      xpEarnedToday: number; coinsEarnedToday: number; restDayAvailableCount: number;
    }[];
    const r = rows[0];
    return {
      xpEarnedToday: Number(r?.xpEarnedToday ?? 0),
      coinsEarnedToday: Number(r?.coinsEarnedToday ?? 0),
      streak: Number(r?.streak ?? 0),
      restDayAvailableCount: Number(r?.restDayAvailableCount ?? 0),
      restDayActive: r?.restDayActive === true,
      restDayActiveTomorrow: r?.restDayActiveTomorrow === true,
    };
  }

  /**
   * Programa el descanso de mañana: gasta 1 pase y fija `users.rest_day_on`, en una transacción con el
   * usuario bloqueado (dos clics a la vez gastan un solo pase).
   */
  async scheduleRestDay(userId: string, todayIso: string): Promise<{ restDayOn: string; restDayAvailableCount: number }> {
    return this.dataSource.transaction(async (manager) => {
      const users = (await manager.query(
        `SELECT ($2::date + 1)::text AS tomorrow, (rest_day_on IS NOT NULL AND rest_day_on > $2::date) AS "alreadyScheduled"
         FROM users WHERE id = $1 FOR UPDATE;`,
        [userId, todayIso],
      )) as { tomorrow: string; alreadyScheduled: boolean }[];
      if (!users[0]) throw new NotFoundException('Usuario no encontrado.');
      if (users[0].alreadyScheduled) throw new ConflictException(REST_DAY_ALREADY_MESSAGE);

      const used = (await manager.query(
        `UPDATE user_inventory SET quantity = quantity - 1
         WHERE user_id = $1 AND quantity >= 1 AND item_id = (SELECT id FROM shop_items WHERE code = $2)
         RETURNING quantity;`,
        [userId, REST_DAY_CODE],
      )) as unknown;
      const left = (Array.isArray(used) && Array.isArray(used[0]) ? used[0] : used) as { quantity: number }[];
      if (!left[0]) throw new ConflictException(REST_DAY_NO_PASS_MESSAGE);

      await manager.query(`UPDATE users SET rest_day_on = $2::date + 1 WHERE id = $1;`, [userId, todayIso]);
      await manager.query(
        `INSERT INTO user_rest_days (user_id, rest_date) VALUES ($1, $2::date + 1) ON CONFLICT DO NOTHING;`,
        [userId, todayIso],
      );
      return { restDayOn: users[0].tomorrow, restDayAvailableCount: Number(left[0].quantity) };
    });
  }

  async startFocus(userId: string, plannedMinutes: number): Promise<FocusView> {
    if (!isValidFocusMinutes(plannedMinutes)) throw new BadRequestException(FOCUS_MINUTES_MESSAGE);
    try {
      const rows = (await this.dataSource.query(
        `INSERT INTO focus_sessions (user_id, planned_minutes) VALUES ($1, $2) RETURNING ${FOCUS_COLUMNS};`,
        [userId, plannedMinutes],
      )) as FocusView[];
      return rows[0];
    } catch (error) {
      // El índice único parcial garantiza un solo enfoque activo aun con dos clics a la vez.
      if ((error as { code?: string }).code === '23505') throw new ConflictException(FOCUS_ALREADY_ACTIVE_MESSAGE);
      throw error;
    }
  }

  async getFocus(userId: string, focusId: string): Promise<FocusView> {
    const rows = (await this.dataSource.query(`SELECT ${FOCUS_COLUMNS} FROM focus_sessions WHERE id = $1 AND user_id = $2;`, [focusId, userId])) as FocusView[];
    if (!rows[0]) throw new NotFoundException(FOCUS_NOT_FOUND_MESSAGE);
    return rows[0];
  }

  async completeFocus(userId: string, focusId: string, todayIso: string): Promise<FocusCompletion> {
    const settings = await this.settings.get();
    return this.dataSource.transaction(async (manager) => {
      await manager.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE;`, [userId]);
      const rows = (await manager.query(
        `SELECT ${FOCUS_COLUMNS}, now() AS "serverNow" FROM focus_sessions WHERE id = $1 AND user_id = $2 FOR UPDATE;`,
        [focusId, userId],
      )) as (FocusView & { serverNow: string })[];
      const row = rows[0];
      if (!row) throw new NotFoundException(FOCUS_NOT_FOUND_MESSAGE);

      const check = checkFocusCompletion({
        status: row.status,
        startedAt: new Date(row.startedAt),
        plannedMinutes: row.plannedMinutes,
        now: new Date(row.serverNow),
      });
      if (check === 'NOT_ACTIVE') throw new ConflictException(FOCUS_NOT_ACTIVE_MESSAGE);
      if (check === 'TOO_EARLY') throw new BadRequestException(FOCUS_TOO_EARLY_MESSAGE);

      const coinsEarned = focusReward({
        plannedMinutes: row.plannedMinutes,
        earnedToday: await this.wallet.earnedToday(manager, userId, todayIso),
        dailyCap: settings.dailyCoinCap,
      });
      const updated = (await manager.query(
        `UPDATE focus_sessions SET status = 'COMPLETED', ended_at = now(), reward_coins = $2
         WHERE id = $1 AND status = 'ACTIVE' RETURNING ${FOCUS_COLUMNS};`,
        [focusId, coinsEarned],
      )) as unknown;
      const session = ((Array.isArray(updated) && Array.isArray(updated[0]) ? updated[0] : updated) as FocusView[])[0];

      let coinBalance: number;
      if (coinsEarned > 0) {
        coinBalance = await this.wallet.credit(manager, userId, coinsEarned, CoinTransactionType.EARN_FOCUS, focusId);
      } else {
        const bal = (await manager.query(`SELECT coin_balance AS b FROM users WHERE id = $1;`, [userId])) as { b: number }[];
        coinBalance = Number(bal[0].b);
      }
      return { session, coinsEarned, coinBalance };
    });
  }

  async abandonFocus(userId: string, focusId: string): Promise<FocusView> {
    const updated = (await this.dataSource.query(
      `UPDATE focus_sessions SET status = 'ABANDONED', ended_at = now()
       WHERE id = $1 AND user_id = $2 AND status = 'ACTIVE' RETURNING ${FOCUS_COLUMNS};`,
      [focusId, userId],
    )) as unknown;
    const rows = ((Array.isArray(updated) && Array.isArray(updated[0]) ? updated[0] : updated) as FocusView[]) ?? [];
    if (!rows[0]) {
      await this.getFocus(userId, focusId); // 404 si no existe o es ajeno
      throw new ConflictException(FOCUS_NOT_ACTIVE_MESSAGE);
    }
    return rows[0];
  }
}
