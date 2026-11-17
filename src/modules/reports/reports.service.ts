import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActivitiesService } from '../activities/services/activities.service.js';
import { REPORT_MESSAGES } from '../../common/constants/report-messages.constant.js';
import { ActivityProgressDto } from './dto/activity-progress-response.dto.js';
import { DateRangeQueryDto } from './dto/date-range-query.dto.js';
import { MemberContributionDto } from './dto/member-contribution-response.dto.js';
import { ProjectSummaryResponseDto } from './dto/project-summary-response.dto.js';
import { ProjectTrendsResponseDto, TrendDataPointDto } from './dto/project-trends-response.dto.js';
import {
  RawActivityProgressRow,
  RawMemberContributionRow,
  RawProjectSummaryRow,
  RawTrendRow,
} from './interfaces/raw-report-rows.interface.js';

@Injectable()
export class ReportsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly activitiesService: ActivitiesService,
  ) {}

  /** Rellena los logs de días que nadie abrió, para que cuenten como programados. */
  private async syncLogs(projectId: string, from?: string, to?: string): Promise<void> {
    const today = this.activitiesService.getTodayIsoString();
    await this.activitiesService.ensureLogsForRange(projectId, from ?? '0000-01-01', to ?? today);
  }

  /**
   * Resumen general cuantitativo del proyecto (KPIs y Gráfica de Dona).
   */
  public async getProjectSummary(projectId: string): Promise<ProjectSummaryResponseDto> {
    await this.syncLogs(projectId);
    const rawResult = (await this.dataSource.query(
      `
      SELECT 
        COUNT(DISTINCT a.id)::int AS "totalActivities",
        COUNT(DISTINCT CASE WHEN l.status = 'COMPLETED' THEN l.id END)::int AS "completedTasks",
        COUNT(DISTINCT CASE WHEN l.status = 'PENDING' THEN l.id END)::int AS "pendingTasks",
        -- "en progreso" agrupa también las tareas en revisión: son trabajo en curso y
        -- así completadas + pendientes + en progreso suman siempre lo programado.
        COUNT(DISTINCT CASE WHEN l.status IN ('IN_PROGRESS', 'IN_REVIEW') THEN l.id END)::int AS "inProgressTasks",
        COALESCE(SUM(l.xp_earned), 0)::int AS "totalXpGenerated",
        (
          SELECT COUNT(*)::int FROM project_members pm WHERE pm.project_id = p.id
        ) AS "activeMembersCount"
      FROM projects p
      LEFT JOIN activities a ON a.project_id = p.id AND a.is_active = TRUE
      LEFT JOIN activity_logs l ON l.activity_id = a.id
      WHERE p.id = $1
      GROUP BY p.id;
      `,
      [projectId],
    )) as RawProjectSummaryRow[];

    if (!rawResult || rawResult.length === 0) {
      throw new NotFoundException(REPORT_MESSAGES.PROJECT_NOT_FOUND);
    }

    const row = rawResult[0];
    const completedTasks = Number(row.completedTasks);
    const pendingTasks = Number(row.pendingTasks);
    const inProgressTasks = Number(row.inProgressTasks);
    const totalScheduled = completedTasks + pendingTasks + inProgressTasks;

    const completionPercentage =
      totalScheduled > 0 ? Number(((completedTasks / totalScheduled) * 100).toFixed(2)) : 0;

    return {
      projectId,
      totalActivities: Number(row.totalActivities),
      completedTasks,
      pendingTasks,
      inProgressTasks,
      completionPercentage,
      totalXpGenerated: Number(row.totalXpGenerated),
      activeMembersCount: Number(row.activeMembersCount),
    };
  }

  /**
   * Tendencias temporales de avance continuo (Gráfica de Líneas / Área).
   * Genera series de fechas ininterrumpidas mediante generate_series.
   */
  public async getProjectTrends(
    projectId: string,
    query: DateRangeQueryDto,
  ): Promise<ProjectTrendsResponseDto> {
    this.validateDateRange(query.from, query.to);
    await this.syncLogs(projectId, query.from, query.to);

    const rawSeries = (await this.dataSource.query(
      `
      WITH date_range AS (
        SELECT generate_series($2::date, $3::date, '1 day'::interval)::date AS calendar_date
      )
      SELECT 
        dr.calendar_date::text AS "date",
        COUNT(CASE WHEN l.status = 'COMPLETED' THEN 1 END)::int AS "completedCount",
        COUNT(l.id)::int AS "totalScheduledCount",
        COALESCE(SUM(l.xp_earned), 0)::int AS "xpEarned"
      FROM date_range dr
      LEFT JOIN activities a ON a.project_id = $1 AND a.is_active = TRUE
      LEFT JOIN activity_logs l ON l.activity_id = a.id AND l.execution_date = dr.calendar_date
      GROUP BY dr.calendar_date
      ORDER BY dr.calendar_date ASC;
      `,
      [projectId, query.from, query.to],
    )) as RawTrendRow[];

    const series: TrendDataPointDto[] = rawSeries.map((row) => ({
      date: String(row.date),
      completedCount: Number(row.completedCount),
      totalScheduledCount: Number(row.totalScheduledCount),
      xpEarned: Number(row.xpEarned),
    }));

    return {
      projectId,
      from: query.from,
      to: query.to,
      totalDataPoints: series.length,
      series,
    };
  }

  /**
   * Desglose de aporte y cumplimiento por cada colaborador del proyecto (Gráfica de Barras).
   */
  public async getMemberContributions(projectId: string): Promise<MemberContributionDto[]> {
    await this.syncLogs(projectId);
    const rawRows = (await this.dataSource.query(
      `
      SELECT 
        u.id AS "userId",
        u.username,
        TRIM(CONCAT(u.first_name, ' ', COALESCE(u.middle_name, ''), ' ', u.paternal_surname)) AS "fullName",
        COALESCE(s.assigned, 0)::int AS "assignedTasksCount",
        COALESCE(s.completed, 0)::int AS "completedTasksCount",
        COALESCE(s.xp, 0)::int AS "totalXpContributed"
      FROM project_members pm
      INNER JOIN users u ON u.id = pm.user_id
      LEFT JOIN (
        -- Una fila por ocurrencia (log). Se atribuye a quien la completó o,
        -- si sigue pendiente, a quien tiene la actividad asignada.
        SELECT
          COALESCE(l.user_id, a.assigned_to) AS user_id,
          COUNT(*) AS assigned,
          COUNT(CASE WHEN l.status = 'COMPLETED' THEN 1 END) AS completed,
          SUM(l.xp_earned) AS xp
        FROM activity_logs l
        INNER JOIN activities a ON a.id = l.activity_id
        WHERE a.project_id = $1 AND a.is_active = TRUE
        GROUP BY COALESCE(l.user_id, a.assigned_to)
      ) s ON s.user_id = u.id
      WHERE pm.project_id = $1
      ORDER BY "totalXpContributed" DESC, "completedTasksCount" DESC;
      `,
      [projectId],
    )) as RawMemberContributionRow[];

    return rawRows.map((row) => {
      const assigned = Number(row.assignedTasksCount);
      const completed = Number(row.completedTasksCount);
      const percentage = assigned > 0 ? Number(((completed / assigned) * 100).toFixed(2)) : 0;

      return {
        userId: row.userId,
        username: row.username,
        fullName: row.fullName.replace(/\s+/g, ' '),
        assignedTasksCount: assigned,
        completedTasksCount: completed,
        completionPercentage: percentage,
        totalXpContributed: Number(row.totalXpContributed),
      };
    });
  }

  /**
   * Avance de cada actividad: ocurrencias programadas vs. completadas (Gráfica de barras apiladas).
   * Las actividades sin ocurrencias aún (p. ej. única con fecha futura) devuelven 0 programadas.
   */
  public async getActivityProgress(projectId: string): Promise<ActivityProgressDto[]> {
    await this.syncLogs(projectId);
    const rawRows = (await this.dataSource.query(
      `
      SELECT
        a.id AS "activityId",
        a.title,
        a.activity_type AS "activityType",
        u.username AS "assignedToUsername",
        a.xp_reward::int AS "xpReward",
        COUNT(l.id)::int AS "scheduledCount",
        COUNT(CASE WHEN l.status = 'COMPLETED' THEN 1 END)::int AS "completedCount",
        COUNT(CASE WHEN l.status IN ('IN_PROGRESS', 'IN_REVIEW') THEN 1 END)::int AS "inProgressCount",
        COUNT(CASE WHEN l.status = 'PENDING' THEN 1 END)::int AS "pendingCount",
        COALESCE(SUM(l.xp_earned), 0)::int AS "totalXpEarned",
        MAX(l.completed_at) AS "lastCompletedAt"
      FROM activities a
      LEFT JOIN users u ON u.id = a.assigned_to
      LEFT JOIN activity_logs l ON l.activity_id = a.id
      WHERE a.project_id = $1 AND a.is_active = TRUE
      GROUP BY a.id, u.username
      ORDER BY a.created_at ASC, a.id ASC;
      `,
      [projectId],
    )) as RawActivityProgressRow[];

    return rawRows.map((row) => {
      const scheduled = Number(row.scheduledCount);
      const completed = Number(row.completedCount);
      return {
        activityId: row.activityId,
        title: row.title,
        activityType: row.activityType,
        assignedToUsername: row.assignedToUsername ?? null,
        xpReward: Number(row.xpReward),
        scheduledCount: scheduled,
        completedCount: completed,
        inProgressCount: Number(row.inProgressCount),
        pendingCount: Number(row.pendingCount),
        completionPercentage: scheduled > 0 ? Number(((completed / scheduled) * 100).toFixed(2)) : 0,
        totalXpEarned: Number(row.totalXpEarned),
        lastCompletedAt: row.lastCompletedAt ? new Date(row.lastCompletedAt).toISOString() : null,
      };
    });
  }

  private validateDateRange(fromStr: string, toStr: string): void {
    const from = new Date(`${fromStr}T00:00:00Z`);
    const to = new Date(`${toStr}T00:00:00Z`);

    if (from.getTime() > to.getTime()) {
      throw new BadRequestException(REPORT_MESSAGES.INVALID_DATE_RANGE);
    }

    const diffDays = Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays > 90) {
      throw new BadRequestException(REPORT_MESSAGES.RANGE_EXCEEDS_MAX_DAYS);
    }
  }
}

