import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { ACTIVITY_MESSAGES } from '../../../common/constants/activity-messages.constant.js';
import { GAMIFICATION_MESSAGES } from '../../../common/constants/gamification-messages.constant.js';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { LogStatus } from '../../../common/enums/log-status.enum.js';
import { ProjectRole } from '../../../common/enums/project-role.enum.js';
import { RecurrenceFrequency } from '../../../common/enums/recurrence-frequency.enum.js';
import { SystemRole } from '../../../common/enums/system-role.enum.js';
import { GamificationCalculatorService } from '../../gamification/services/gamification-calculator.service.js';
import { STREAK_FREEZE_CODE } from '../../shop/shop.catalog.js';
import { bridgeStreak, missedDays } from '../../gamification/rules/streak.rules.js';
import { isRewardEligible, withheldProgress } from '../../gamification/rules/reward.rules.js';
import { coinsForCompletion } from '../../economy/economy.rules.js';
import { CoinTransactionType } from '../../economy/entities/coin-transaction.entity.js';
import { WalletService } from '../../economy/wallet.service.js';
import { GamificationSettingsService } from '../../gamification/services/gamification-settings.service.js';
import { ProjectMember } from '../../projects/entities/project-member.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { ProjectActivityItem, TodayActivityItem } from '../dto/activity-response.dto.js';
import { CompleteActivityDto } from '../dto/complete-activity.dto.js';
import { CompletionResponseDto } from '../dto/completion-response.dto.js';
import { ActivityStatusResponseDto } from '../dto/activity-status-response.dto.js';
import { CreateActivityDto } from '../dto/create-activity.dto.js';
import { UpdateActivityDto } from '../dto/update-activity.dto.js';
import { UpdateActivityStatusDto } from '../dto/update-activity-status.dto.js';
import { ActivityLog } from '../entities/activity-log.entity.js';
import { RecurrencePatternDto } from '../dto/recurrence-pattern.dto.js';
import { Activity } from '../entities/activity.entity.js';
import { RecurrenceEvaluatorService } from './recurrence-evaluator.service.js';
import { daysAhead, isBeyondAdvanceWindow, streakDayFor } from '../rules/advance.rules.js';

interface RawTodayActivityRow {
  activityId: string;
  projectId?: string;
  title: string;
  description: string | null;
  activityType: ActivityType;
  recurrencePattern: RecurrencePatternDto | null;
  dueDate?: string | null;
  xpReward: number;
  assignedTo: string | null;
  assignedUsername: string | null;
  logId: string;
  executionDate: string;
  status: TodayActivityItem['status'];
  xpEarned: number;
  completedAt: Date | null;
}

const MAX_BACKFILL_DAYS = 90;

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Activity)
    private readonly activityRepository: Repository<Activity>,
    private readonly dataSource: DataSource,
    private readonly recurrenceEvaluator: RecurrenceEvaluatorService,
    private readonly gamificationCalculator: GamificationCalculatorService,
    private readonly gamificationSettings: GamificationSettingsService,
    private readonly wallet: WalletService,
  ) {}

  async createActivity(
    projectId: string,
    dto: CreateActivityDto,
    systemRole?: SystemRole,
  ): Promise<Activity> {
    if (dto.xpReward !== undefined && systemRole !== SystemRole.SUPER_ADMIN) {
      throw new ForbiddenException(ACTIVITY_MESSAGES.XP_REWARD_ADMIN_ONLY);
    }

    if (
      dto.activityType === ActivityType.RECURRING &&
      dto.recurrencePattern?.freq === RecurrenceFrequency.WEEKLY &&
      !dto.recurrencePattern.days?.length
    ) {
      throw new BadRequestException(ACTIVITY_MESSAGES.WEEKLY_DAYS_REQUIRED);
    }

    if (dto.assignedTo) {
      await this.verifyUserIsProjectMember(projectId, dto.assignedTo);
    }

    const activity = this.activityRepository.create({
      projectId,
      assignedTo: dto.assignedTo ?? null,
      title: dto.title,
      description: dto.description ?? null,
      activityType: dto.activityType,
      recurrencePattern:
        dto.activityType === ActivityType.RECURRING ? (dto.recurrencePattern ?? null) : null,
      dueDate: dto.activityType === ActivityType.ONCE ? (dto.dueDate ?? null) : null,
      xpReward: dto.xpReward ?? 50,
      isActive: true,
    });

    const savedActivity = await this.activityRepository.save(activity);

    const todayStr = this.getTodayIsoString();
    if (savedActivity.activityType === ActivityType.ONCE && savedActivity.dueDate === todayStr) {
      await this.idempotentInsertActivityLog(
        savedActivity.id,
        savedActivity.assignedTo,
        todayStr,
      );
    }

    return savedActivity;
  }

  async updateActivity(
    projectId: string,
    activityId: string,
    dto: UpdateActivityDto,
    systemRole?: SystemRole,
  ): Promise<Activity> {
    if (dto.xpReward !== undefined && systemRole !== SystemRole.SUPER_ADMIN) {
      throw new ForbiddenException(ACTIVITY_MESSAGES.XP_REWARD_ADMIN_ONLY);
    }

    const activity = await this.activityRepository.findOne({
      where: { id: activityId, projectId, isActive: true },
    });

    if (!activity) {
      throw new NotFoundException(GAMIFICATION_MESSAGES.ACTIVITY_NOT_IN_PROJECT);
    }

    const nextType = dto.activityType ?? activity.activityType;
    const nextRecurrence =
      nextType === ActivityType.RECURRING
        ? dto.recurrencePattern !== undefined
          ? dto.recurrencePattern
          : activity.recurrencePattern
        : null;
    const nextDueDate =
      nextType === ActivityType.ONCE
        ? dto.dueDate !== undefined
          ? dto.dueDate
          : activity.dueDate
        : null;

    if (nextType === ActivityType.ONCE && !nextDueDate) {
      throw new BadRequestException(ACTIVITY_MESSAGES.DUE_DATE_REQUIRED);
    }

    if (nextType === ActivityType.RECURRING && !nextRecurrence) {
      throw new BadRequestException(ACTIVITY_MESSAGES.RECURRENCE_PATTERN_REQUIRED);
    }

    if (
      nextType === ActivityType.RECURRING &&
      nextRecurrence?.freq === RecurrenceFrequency.WEEKLY &&
      !nextRecurrence.days?.length
    ) {
      throw new BadRequestException(ACTIVITY_MESSAGES.WEEKLY_DAYS_REQUIRED);
    }

    if (dto.assignedTo !== undefined && dto.assignedTo !== null) {
      await this.verifyUserIsProjectMember(projectId, dto.assignedTo);
    }

    const updatedActivity: Activity = Object.assign(new Activity(), activity, {
      title: dto.title ?? activity.title,
      description:
        dto.description !== undefined
          ? dto.description?.trim()
            ? dto.description.trim()
            : null
          : activity.description,
      activityType: nextType,
      recurrencePattern: nextRecurrence,
      dueDate: nextDueDate,
      assignedTo: dto.assignedTo !== undefined ? dto.assignedTo : activity.assignedTo,
      xpReward: dto.xpReward !== undefined ? dto.xpReward : activity.xpReward,
    });

    const savedActivity = await this.activityRepository.save(updatedActivity);

    const todayStr = this.getTodayIsoString();
    if (this.recurrenceEvaluator.shouldExecuteOnDate(savedActivity, todayStr)) {
      await this.idempotentInsertActivityLog(
        savedActivity.id,
        savedActivity.assignedTo,
        todayStr,
      );
    }

    return savedActivity;
  }

  async getTodayActivities(
    projectId: string,
    targetDate?: string,
  ): Promise<TodayActivityItem[]> {
    const targetDateStr = targetDate ?? this.getTodayIsoString();
    this.assertAdvanceAllowed(targetDateStr);

    const activeActivities = await this.activityRepository.find({
      where: { projectId, isActive: true },
    });

    const applicableActivities = activeActivities.filter((act) =>
      this.recurrenceEvaluator.shouldExecuteOnDate(act, targetDateStr),
    );

    await Promise.all(
      applicableActivities.map((act) =>
        this.idempotentInsertActivityLog(act.id, act.assignedTo, targetDateStr),
      ),
    );

    return this.queryTodayActivitiesWithLogs(projectId, targetDateStr);
  }

  async getMyDailyActivities(
    userId: string,
    targetDate?: string,
  ): Promise<TodayActivityItem[]> {
    const targetDateStr = targetDate ?? this.getTodayIsoString();
    this.assertAdvanceAllowed(targetDateStr);

    const activitiesQuery = `
      SELECT 
        a.id,
        a.project_id AS "projectId",
        a.assigned_to AS "assignedTo",
        a.title,
        a.description,
        a.activity_type AS "activityType",
        a.recurrence_pattern AS "recurrencePattern",
        a.due_date::text AS "dueDate",
        a.xp_reward AS "xpReward",
        a.is_active AS "isActive"
      FROM activities a
      INNER JOIN projects p ON p.id = a.project_id
      INNER JOIN project_members pm ON pm.project_id = p.id
      WHERE pm.user_id = $1
        AND pm.role IN ('OWNER', 'MEMBER')
        AND p.is_archived = FALSE
        AND a.is_active = TRUE
        AND (a.assigned_to = $1 OR a.assigned_to IS NULL);
    `;

    const userActivities = (await this.dataSource.query(activitiesQuery, [
      userId,
    ])) as Activity[];

    const applicableActivities = userActivities.filter((act) =>
      this.recurrenceEvaluator.shouldExecuteOnDate(act, targetDateStr),
    );

    await Promise.all(
      applicableActivities.map((act) =>
        this.idempotentInsertActivityLog(
          act.id,
          act.assignedTo,
          targetDateStr,
        ),
      ),
    );

    const logsQuery = `
      SELECT 
        a.id AS "activityId",
        a.project_id AS "projectId",
        a.title,
        a.description,
        a.activity_type AS "activityType",
        a.recurrence_pattern AS "recurrencePattern",
        a.due_date::text AS "dueDate",
        a.xp_reward AS "xpReward",
        a.assigned_to AS "assignedTo",
        u.username AS "assignedUsername",
        l.id AS "logId",
        l.execution_date::text AS "executionDate",
        l.status AS "status",
        l.xp_earned AS "xpEarned",
        l.completed_at AS "completedAt"
      FROM activities a
      INNER JOIN projects p ON p.id = a.project_id
      INNER JOIN project_members pm ON pm.project_id = p.id
      LEFT JOIN users u ON a.assigned_to = u.id
      INNER JOIN activity_logs l ON l.activity_id = a.id AND l.execution_date = $2
      WHERE pm.user_id = $1
        AND pm.role IN ('OWNER', 'MEMBER')
        AND p.is_archived = FALSE
        AND a.is_active = TRUE
        AND (a.assigned_to = $1 OR a.assigned_to IS NULL)
      ORDER BY l.status ASC, a.created_at ASC;
    `;

    const rows = (await this.dataSource.query(logsQuery, [
      userId,
      targetDateStr,
    ])) as RawTodayActivityRow[];

    return rows.map((row) => ({
      activityId: row.activityId,
      projectId: row.projectId,
      title: row.title,
      description: row.description,
      activityType: row.activityType,
      recurrencePattern: row.recurrencePattern ?? null,
      dueDate: row.dueDate ?? null,
      xpReward: Number(row.xpReward),
      assignedTo: row.assignedTo,
      assignedUsername: row.assignedUsername,
      logId: row.logId,
      executionDate: String(row.executionDate),
      status: row.status,
      xpEarned: Number(row.xpEarned),
      completedAt: row.completedAt,
    }));
  }

  async listProjectActivities(projectId: string): Promise<ProjectActivityItem[]> {
    const rows = (await this.dataSource.query(
      `
      SELECT
        a.id AS "activityId",
        a.title,
        a.description,
        a.activity_type AS "activityType",
        a.recurrence_pattern AS "recurrencePattern",
        a.due_date::text AS "dueDate",
        a.xp_reward AS "xpReward",
        a.assigned_to AS "assignedTo",
        u.username AS "assignedUsername",
        a.created_at AS "createdAt"
      FROM activities a
      LEFT JOIN users u ON u.id = a.assigned_to
      WHERE a.project_id = $1 AND a.is_active = TRUE
      ORDER BY a.created_at ASC;
      `,
      [projectId],
    )) as ProjectActivityItem[];

    return rows.map((row) => ({ ...row, xpReward: Number(row.xpReward) }));
  }

  async ensureLogsForRange(projectId: string, from: string, to: string): Promise<void> {
    await this.ensureLogsForProjects([projectId], from, to);
  }

  async ensureLogsForProjects(projectIds: string[], from: string, to: string): Promise<number> {
    if (projectIds.length === 0) {
      return 0;
    }
    const today = this.getTodayIsoString();
    const earliest = this.addDays(today, -MAX_BACKFILL_DAYS);
    const rangeStart = from < earliest ? earliest : from;
    const rangeEnd = to > today ? today : to;
    if (rangeStart > rangeEnd) {
      return 0;
    }

    const activities = await this.activityRepository.find({
      where: { projectId: In(projectIds), isActive: true },
    });

    const occurrences = activities.flatMap((activity) => {
      const createdDay = activity.createdAt.toISOString().split('T')[0];
      const start = createdDay > rangeStart ? createdDay : rangeStart;
      return this.buildDateRange(start, rangeEnd)
        .filter((day) => this.recurrenceEvaluator.shouldExecuteOnDate(activity, day))
        .map((day) => ({
          activityId: activity.id,
          userId: activity.assignedTo,
          executionDate: day,
        }));
    });

    if (occurrences.length === 0) {
      return 0;
    }

    const activityIds = occurrences.map((o) => o.activityId);
    const userIds = occurrences.map((o) => o.userId);
    const dates = occurrences.map((o) => o.executionDate);

    const inserted = (await this.dataSource.query(
      `
      INSERT INTO activity_logs (activity_id, user_id, execution_date)
      SELECT t.activity_id, t.user_id, t.execution_date
      FROM unnest($1::uuid[], $2::uuid[], $3::date[]) AS t(activity_id, user_id, execution_date)
      ON CONFLICT (activity_id, execution_date) DO NOTHING
      RETURNING id;
      `,
      [activityIds, userIds, dates],
    )) as unknown;
    return Array.isArray(inserted) ? inserted.length : 0;
  }

  private buildDateRange(startIso: string, endIso: string): string[] {
    if (startIso > endIso) {
      return [];
    }
    const startMs = Date.parse(`${startIso}T00:00:00Z`);
    const endMs = Date.parse(`${endIso}T00:00:00Z`);
    const totalDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1;
    return Array.from({ length: totalDays }, (_, offset) => this.addDays(startIso, offset));
  }

  private addDays(isoDate: string, days: number): string {
    const date = new Date(`${isoDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().split('T')[0];
  }

  public async completeActivity(
    projectId: string,
    activityId: string,
    actingUserId: string,
    dto: CompleteActivityDto,
  ): Promise<CompletionResponseDto> {
    const targetDate = dto.executionDate || this.getTodayIsoString();
    const settings = await this.gamificationSettings.get();

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const activity = await manager.findOne(Activity, {
        where: { id: activityId, projectId, isActive: true },
      });

      if (!activity) {
        throw new NotFoundException(GAMIFICATION_MESSAGES.ACTIVITY_NOT_IN_PROJECT);
      }

      this.assertAdvanceAllowed(targetDate, activity);
      await this.validateAssignmentPermissions(manager, projectId, activity, actingUserId);

      const beneficiaryUserId = activity.assignedTo ?? actingUserId;
      // Adelantar una tarea futura cuenta para hoy: la racha avanza por el día en que de verdad se hizo.
      const streakDay = streakDayFor(targetDate, this.getTodayIsoString());

      const log = await this.lockOrCreateActivityLog(
        manager,
        activityId,
        beneficiaryUserId,
        targetDate,
      );

      if (log.status === LogStatus.COMPLETED) {
        throw new ConflictException(GAMIFICATION_MESSAGES.ALREADY_COMPLETED);
      }

      const user = await this.lockUserRecord(manager, beneficiaryUserId);

      const now = new Date();
      const rewarded = isRewardEligible({
        activityType: activity.activityType,
        activityCreatedAt: activity.createdAt,
        completedAt: now,
        minTaskAgeMinutes: settings.minTaskAgeMinutes,
      });

      // Congeladores de racha: cada uno cubre un día perdido (solo se gastan si alcanzan para todos).
      let freezesUsed = 0;
      let lastCompleted: string | Date | null = user.lastCompletedDate;
      if (rewarded && user.currentStreak > 0 && missedDays(user.lastCompletedDate, streakDay) > 0) {
        const bridge = bridgeStreak({
          lastCompletedDate: user.lastCompletedDate,
          executionDate: streakDay,
          currentStreak: user.currentStreak,
          freezes: await this.freezeCount(manager, beneficiaryUserId),
          restDayOn: user.restDayOn,
        });
        freezesUsed = bridge.freezesUsed;
        lastCompleted = bridge.effectiveLastCompleted;
        if (freezesUsed > 0) {
          await this.consumeFreezes(manager, beneficiaryUserId, freezesUsed);
        }
      }

      const progress = rewarded
        ? this.gamificationCalculator.calculateGamificationProgress(
            lastCompleted,
            streakDay,
            user.currentStreak,
            activity.xpReward,
            user.totalXp,
            user.currentLevel,
            settings,
          )
        : withheldProgress(user);

      log.status = LogStatus.COMPLETED;
      log.xpEarned = progress.earnedXp;
      log.completedAt = now;
      log.statusChangedAt = now;
      log.userId = beneficiaryUserId;
      await manager.save(ActivityLog, log);

      // Sin recompensa el usuario no cambia: tampoco avanza la racha.
      let coinsEarned = 0;
      let coinBalance = user.coinBalance;
      if (rewarded) {
        user.totalXp = progress.newTotalXp;
        user.currentLevel = progress.newLevel;
        user.currentStreak = progress.newStreak;
        user.lastCompletedDate = streakDay;
        await manager.save(User, user);

        // Mismas transacción y bloqueo que el XP: el libro y el saldo nunca se desfasan.
        coinsEarned = coinsForCompletion({
          earnedXp: progress.earnedXp,
          coinRate: settings.coinRate,
          earnedToday: await this.wallet.earnedToday(manager, beneficiaryUserId, this.getTodayIsoString()),
          dailyCap: settings.dailyCoinCap,
        });
        if (coinsEarned > 0) {
          coinBalance = await this.wallet.credit(
            manager,
            beneficiaryUserId,
            coinsEarned,
            CoinTransactionType.EARN_TASK,
            log.id,
          );
        }
      }

      return {
        logId: log.id,
        activityId: activity.id,
        status: log.status,
        xpEarned: progress.earnedXp,
        baseXp: activity.xpReward,
        streakMultiplier: progress.streakMultiplier,
        currentStreak: progress.newStreak,
        newTotalXp: user.totalXp,
        currentLevel: user.currentLevel,
        levelUp: progress.levelUp,
        completedAt: log.completedAt,
        beneficiaryUserId,
        rewardWithheld: !rewarded,
        coinsEarned,
        coinBalance,
        streakFreezeUsed: freezesUsed,
      };
    });
  }

  public async updateActivityStatus(
    projectId: string,
    activityId: string,
    actingUserId: string,
    dto: UpdateActivityStatusDto,
  ): Promise<ActivityStatusResponseDto> {
    const targetDate = dto.executionDate || this.getTodayIsoString();

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const activity = await manager.findOne(Activity, {
        where: { id: activityId, projectId, isActive: true },
      });

      if (!activity) {
        throw new NotFoundException(GAMIFICATION_MESSAGES.ACTIVITY_NOT_IN_PROJECT);
      }

      this.assertAdvanceAllowed(targetDate, activity);
      await this.validateAssignmentPermissions(manager, projectId, activity, actingUserId);

      const log = await this.lockOrCreateActivityLog(
        manager,
        activityId,
        activity.assignedTo ?? actingUserId,
        targetDate,
      );

      if (log.status === LogStatus.COMPLETED) {
        throw new ConflictException(GAMIFICATION_MESSAGES.COMPLETED_STATUS_LOCKED);
      }

      log.status = dto.status;
      log.statusChangedAt = new Date();
      await manager.save(ActivityLog, log);

      return {
        logId: log.id,
        activityId: activity.id,
        status: log.status,
        executionDate: log.executionDate,
      };
    });
  }

  /** Rechaza fechas más allá de la ventana para adelantar; en una fecha futura, la actividad debe tocar ese día. */
  private assertAdvanceAllowed(targetDate: string, activity?: Activity): void {
    const today = this.getTodayIsoString();
    if (isBeyondAdvanceWindow(targetDate, today)) {
      throw new BadRequestException(ACTIVITY_MESSAGES.DATE_TOO_FAR_AHEAD);
    }
    if (activity && daysAhead(targetDate, today) > 0 && !this.recurrenceEvaluator.shouldExecuteOnDate(activity, targetDate)) {
      throw new BadRequestException(ACTIVITY_MESSAGES.NOT_SCHEDULED_ON_DATE);
    }
  }

  private async validateAssignmentPermissions(
    manager: EntityManager,
    projectId: string,
    activity: Activity,
    actingUserId: string,
  ): Promise<void> {
    if (activity.assignedTo && activity.assignedTo !== actingUserId) {
      const member = await manager.findOne(ProjectMember, {
        where: { projectId, userId: actingUserId },
      });
      if (!member || member.role !== ProjectRole.OWNER) {
        throw new ForbiddenException(GAMIFICATION_MESSAGES.NOT_ASSIGNED_OR_OWNER);
      }
    }
  }

  private async lockOrCreateActivityLog(
    manager: EntityManager,
    activityId: string,
    beneficiaryUserId: string,
    targetDate: string,
  ): Promise<ActivityLog> {
    const lockLog = (): Promise<ActivityLog | null> =>
      manager
        .createQueryBuilder(ActivityLog, 'log')
        .setLock('pessimistic_write')
        .where('log.activity_id = :activityId AND log.execution_date = :targetDate', {
          activityId,
          targetDate,
        })
        .getOne();

    const existingLog = await lockLog();
    if (existingLog) {
      return existingLog;
    }

    // Dos peticiones a la vez pueden llegar aquí sin registro: un INSERT normal haría que
    // la perdedora chocara con la restricción única (500). Con ON CONFLICT DO NOTHING la
    // perdedora no falla y, al volver a leer con bloqueo, espera al ganador y ve su estado.
    await manager.query(
      `
      INSERT INTO activity_logs (activity_id, user_id, execution_date, status)
      VALUES ($1, $2, $3, 'PENDING')
      ON CONFLICT (activity_id, execution_date) DO NOTHING;
      `,
      [activityId, beneficiaryUserId, targetDate],
    );

    const lockedLog = await lockLog();
    if (!lockedLog) {
      throw new NotFoundException(GAMIFICATION_MESSAGES.ACTIVITY_NOT_IN_PROJECT);
    }
    return lockedLog;
  }

  private async freezeCount(manager: EntityManager, userId: string): Promise<number> {
    const rows = (await manager.query(
      `SELECT COALESCE(SUM(i.quantity), 0)::int AS qty
       FROM user_inventory i JOIN shop_items s ON s.id = i.item_id
       WHERE i.user_id = $1 AND s.code = $2;`,
      [userId, STREAK_FREEZE_CODE],
    )) as { qty: number }[];
    return Number(rows[0]?.qty ?? 0);
  }

  private async consumeFreezes(manager: EntityManager, userId: string, amount: number): Promise<void> {
    await manager.query(
      `UPDATE user_inventory SET quantity = quantity - $3
       WHERE user_id = $1 AND quantity >= $3
         AND item_id = (SELECT id FROM shop_items WHERE code = $2);`,
      [userId, STREAK_FREEZE_CODE, amount],
    );
  }

  private async lockUserRecord(manager: EntityManager, userId: string): Promise<User> {
    const user = await manager
      .createQueryBuilder(User, 'user')
      .setLock('pessimistic_write')
      .where('user.id = :userId', { userId })
      .getOne();

    if (!user) {
      throw new NotFoundException(GAMIFICATION_MESSAGES.BENEFICIARY_USER_NOT_FOUND);
    }

    return user;
  }

  private async verifyUserIsProjectMember(
    projectId: string,
    userId: string,
  ): Promise<void> {
    const query = `
      SELECT 1 FROM project_members
      WHERE project_id = $1 AND user_id = $2
      LIMIT 1;
    `;
    const records = (await this.dataSource.query(query, [projectId, userId])) as unknown[];
    if (records.length === 0) {
      throw new BadRequestException(ACTIVITY_MESSAGES.ASSIGNED_USER_NOT_MEMBER);
    }
  }

  private async idempotentInsertActivityLog(
    activityId: string,
    userId: string | null,
    executionDate: string,
  ): Promise<void> {
    const query = `
      INSERT INTO activity_logs (activity_id, user_id, execution_date, status)
      VALUES ($1, $2, $3, 'PENDING')
      ON CONFLICT (activity_id, execution_date) DO NOTHING;
    `;
    await this.dataSource.query(query, [activityId, userId, executionDate]);
  }

  private async queryTodayActivitiesWithLogs(
    projectId: string,
    executionDate: string,
  ): Promise<TodayActivityItem[]> {
    const query = `
      SELECT 
        a.id AS "activityId",
        a.title,
        a.description,
        a.activity_type AS "activityType",
        a.recurrence_pattern AS "recurrencePattern",
        a.due_date::text AS "dueDate",
        a.xp_reward AS "xpReward",
        a.assigned_to AS "assignedTo",
        u.username AS "assignedUsername",
        l.id AS "logId",
        l.execution_date::text AS "executionDate",
        l.status AS "status",
        l.xp_earned AS "xpEarned",
        l.completed_at AS "completedAt"
      FROM activities a
      LEFT JOIN users u ON a.assigned_to = u.id
      INNER JOIN activity_logs l ON l.activity_id = a.id AND l.execution_date = $2
      WHERE a.project_id = $1 AND a.is_active = TRUE
      ORDER BY l.status ASC, a.created_at ASC;
    `;

    const rows = (await this.dataSource.query(query, [
      projectId,
      executionDate,
    ])) as RawTodayActivityRow[];

    return rows.map((row) => ({
      activityId: row.activityId,
      title: row.title,
      description: row.description,
      activityType: row.activityType,
      recurrencePattern: row.recurrencePattern ?? null,
      dueDate: row.dueDate ?? null,
      xpReward: Number(row.xpReward),
      assignedTo: row.assignedTo,
      assignedUsername: row.assignedUsername,
      logId: row.logId,
      executionDate: String(row.executionDate),
      status: row.status,
      xpEarned: Number(row.xpEarned),
      completedAt: row.completedAt,
    }));
  }

  public getTodayIsoString(): string {
    return new Date().toISOString().split('T')[0];
  }
}
