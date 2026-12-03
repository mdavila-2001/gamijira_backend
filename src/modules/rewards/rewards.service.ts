import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { RecurrenceEvaluatorService } from '../activities/services/recurrence-evaluator.service.js';
import { ActivitiesService } from '../activities/services/activities.service.js';
import { Activity } from '../activities/entities/activity.entity.js';
import { CoinTransactionType } from '../economy/entities/coin-transaction.entity.js';
import { WalletService } from '../economy/wallet.service.js';
import { BOSS_CHEST_COINS, BossState, bossState, isoWeekRange, remainingWeekDays } from './boss.rules.js';
import { findQuest, QuestView, questsView } from './quests.rules.js';
import { RewardKind } from './entities/reward-claim.entity.js';

export interface BossView extends BossState {
  weekStart: string;
  weekEnd: string;
}

export interface ClaimResult {
  coinsEarned: number;
  coinBalance: number;
}

export const BOSS_NOT_CLAIMABLE_MESSAGE = 'El Boss aún no está derrotado o ya no puedes abrir su cofre.';
export const QUEST_NOT_CLAIMABLE_MESSAGE = 'Esta misión aún no está cumplida o ya la reclamaste.';
export const QUEST_NOT_FOUND_MESSAGE = 'La misión no existe.';

/**
 * Boss semanal de proyecto y misiones diarias. Nada de esto se guarda salvo el cobro:
 * el progreso se deriva con agregados SQL de `activity_logs` y las reglas puras.
 */
@Injectable()
export class RewardsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly activities: ActivitiesService,
    private readonly evaluator: RecurrenceEvaluatorService,
    private readonly wallet: WalletService,
  ) {}

  async getBoss(projectId: string, userId: string): Promise<BossView> {
    const today = this.activities.getTodayIsoString();
    const week = isoWeekRange(today);
    await this.activities.ensureLogsForRange(projectId, week.from, today);

    const [counts, claimed, expectedLater] = await Promise.all([
      this.weekCounts(projectId, userId, week),
      this.isClaimed(this.dataSource, userId, RewardKind.BOSS_WEEK, this.bossKey(projectId, week.from)),
      this.expectedAfterToday(projectId, today, week.to),
    ]);

    return {
      ...bossState({ total: counts.total + expectedLater, done: counts.done, contributed: counts.mine > 0, claimed }),
      weekStart: week.from,
      weekEnd: week.to,
    };
  }

  async claimBoss(projectId: string, userId: string): Promise<ClaimResult> {
    const boss = await this.getBoss(projectId, userId);
    if (!boss.claimable) {
      throw new ConflictException(BOSS_NOT_CLAIMABLE_MESSAGE);
    }
    return this.dataSource.transaction(async (manager) => {
      const claimId = await this.insertClaim(manager, userId, RewardKind.BOSS_WEEK, this.bossKey(projectId, boss.weekStart), BOSS_NOT_CLAIMABLE_MESSAGE);
      const coinBalance = await this.wallet.credit(manager, userId, BOSS_CHEST_COINS, CoinTransactionType.EARN_BOSS, claimId);
      return { coinsEarned: BOSS_CHEST_COINS, coinBalance };
    });
  }

  async getQuests(userId: string): Promise<QuestView[]> {
    const today = this.activities.getTodayIsoString();
    const [metrics, claimedCodes] = await Promise.all([this.questMetrics(userId, today), this.claimedQuestCodes(userId, today)]);
    return questsView(metrics, claimedCodes);
  }

  async claimQuest(userId: string, code: string): Promise<ClaimResult> {
    const quest = findQuest(code);
    if (!quest) {
      throw new NotFoundException(QUEST_NOT_FOUND_MESSAGE);
    }
    const today = this.activities.getTodayIsoString();
    const view = (await this.getQuests(userId)).find((q) => q.code === quest.code);
    if (!view?.claimable) {
      throw new ConflictException(QUEST_NOT_CLAIMABLE_MESSAGE);
    }
    return this.dataSource.transaction(async (manager) => {
      const claimId = await this.insertClaim(manager, userId, RewardKind.QUEST_DAY, `${quest.code}:${today}`, QUEST_NOT_CLAIMABLE_MESSAGE);
      const coinBalance = await this.wallet.credit(manager, userId, quest.coins, CoinTransactionType.EARN_QUEST, claimId);
      return { coinsEarned: quest.coins, coinBalance };
    });
  }

  private bossKey(projectId: string, weekStart: string): string {
    return `${projectId}:${weekStart}`;
  }

  /** `ON CONFLICT DO NOTHING`: si otra petición ya cobró, no hay fila y respondemos 409. */
  private async insertClaim(
    manager: EntityManager,
    userId: string,
    kind: RewardKind,
    referenceKey: string,
    conflictMessage: string,
  ): Promise<string> {
    const rows = (await manager.query(
      `
      INSERT INTO reward_claims (user_id, kind, reference_key)
      VALUES ($1, $2, $3)
      ON CONFLICT (user_id, kind, reference_key) DO NOTHING
      RETURNING id;
      `,
      [userId, kind, referenceKey],
    )) as { id: string }[];
    if (!rows[0]) {
      throw new ConflictException(conflictMessage);
    }
    return rows[0].id;
  }

  private async isClaimed(
    runner: Pick<DataSource, 'query'>,
    userId: string,
    kind: RewardKind,
    referenceKey: string,
  ): Promise<boolean> {
    const rows = (await runner.query(
      `SELECT 1 FROM reward_claims WHERE user_id = $1 AND kind = $2 AND reference_key = $3 LIMIT 1;`,
      [userId, kind, referenceKey],
    )) as unknown[];
    return rows.length > 0;
  }

  /** Total, completadas y completadas por el usuario de la semana, en una sola consulta. */
  private async weekCounts(
    projectId: string,
    userId: string,
    week: { from: string; to: string },
  ): Promise<{ total: number; done: number; mine: number }> {
    const rows = (await this.dataSource.query(
      `
      SELECT COUNT(*)::int AS total,
             (COUNT(*) FILTER (WHERE l.status = 'COMPLETED'))::int AS done,
             (COUNT(*) FILTER (WHERE l.status = 'COMPLETED' AND l.user_id = $2 AND l.xp_earned > 0))::int AS mine
      FROM activity_logs l
      JOIN activities a ON a.id = l.activity_id
      WHERE a.project_id = $1 AND a.is_active
        AND l.execution_date BETWEEN $3::date AND $4::date;
      `,
      [projectId, userId, week.from, week.to],
    )) as { total: number; done: number; mine: number }[];
    return rows[0] ?? { total: 0, done: 0, mine: 0 };
  }

  /** Ocurrencias que aún no tienen registro porque su día no ha llegado. */
  private async expectedAfterToday(projectId: string, today: string, weekEnd: string): Promise<number> {
    const days = remainingWeekDays(today, weekEnd);
    if (days.length === 0) {
      return 0;
    }
    const all = await this.dataSource.getRepository(Activity).find({ where: { projectId, isActive: true } });
    // Una tarea única ya registrada (p. ej. completada antes de su fecha límite) no vuelve a esperarse en esa fecha.
    const logged = (await this.dataSource.query(
      `SELECT DISTINCT l.activity_id AS id FROM activity_logs l INNER JOIN activities a ON a.id = l.activity_id WHERE a.project_id = $1 AND a.activity_type = 'ONCE';`,
      [projectId],
    )) as { id: string }[];
    const loggedOnce = new Set(logged.map((row) => row.id));
    const activities = all.filter((activity) => !loggedOnce.has(activity.id));
    return activities.reduce(
      (sum, activity) => sum + days.filter((day) => this.evaluator.shouldExecuteOnDate(activity, day)).length,
      0,
    );
  }

  private async questMetrics(userId: string, day: string): Promise<{ tasks: number; xp: number }> {
    const rows = (await this.dataSource.query(
      `
      SELECT COUNT(*)::int AS tasks, COALESCE(SUM(xp_earned), 0)::int AS xp
      FROM activity_logs
      WHERE user_id = $1 AND status = 'COMPLETED' AND xp_earned > 0
        AND completed_at >= $2::date AND completed_at < $2::date + 1;
      `,
      [userId, day],
    )) as { tasks: number; xp: number }[];
    return rows[0] ?? { tasks: 0, xp: 0 };
  }

  private async claimedQuestCodes(userId: string, day: string): Promise<Set<string>> {
    const rows = (await this.dataSource.query(
      `SELECT split_part(reference_key, ':', 1) AS code FROM reward_claims WHERE user_id = $1 AND kind = $2 AND reference_key LIKE $3;`,
      [userId, RewardKind.QUEST_DAY, `%:${day}`],
    )) as { code: string }[];
    return new Set(rows.map((r) => r.code));
  }
}
