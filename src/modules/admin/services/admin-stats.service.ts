import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  AdminStats,
  AdminStatsProjectSummary,
  AdminStatsTopUser,
} from '../admin.types.js';

interface UserAggregateRow {
  totalUsers: string | number;
  activeUsers: string | number;
  superAdmins: string | number;
  totalXpAwarded: string | number;
  averageLevel: string | number;
  maxStreak: string | number;
}

interface ProjectAggregateRow {
  totalProjects: string | number;
  activeProjects: string | number;
}

interface ActivityAggregateRow {
  totalActivities: string | number;
  onceActivities: string | number;
  recurringActivities: string | number;
}

interface CompletionAggregateRow {
  totalCompletions: string | number;
  completionsLast7Days: string | number;
}

@Injectable()
export class AdminStatsService {
  constructor(private readonly dataSource: DataSource) {}

  /** Devuelve métricas globales de la plataforma para el panel de administración. */
  async getStats(): Promise<AdminStats> {
    const [userRows, projectRows, activityRows, completionRows, topUsersRows, topProjectsRows] =
      await Promise.all([
        this.dataSource.query(
          `
          SELECT
            COUNT(*) AS "totalUsers",
            COUNT(*) FILTER (WHERE is_active = TRUE) AS "activeUsers",
            COUNT(*) FILTER (WHERE system_role = 'SUPER_ADMIN') AS "superAdmins",
            COALESCE(SUM(total_xp) FILTER (WHERE system_role = 'USER'), 0) AS "totalXpAwarded",
            COALESCE(ROUND(AVG(current_level) FILTER (WHERE system_role = 'USER' AND is_active = TRUE), 1), 0) AS "averageLevel",
            COALESCE(MAX(current_streak) FILTER (WHERE system_role = 'USER'), 0) AS "maxStreak"
          FROM users;
          `,
        ) as Promise<UserAggregateRow[]>,
        this.dataSource.query(
          `
          SELECT
            COUNT(*) AS "totalProjects",
            COUNT(*) FILTER (WHERE is_archived = FALSE) AS "activeProjects"
          FROM projects;
          `,
        ) as Promise<ProjectAggregateRow[]>,
        this.dataSource.query(
          `
          SELECT
            COUNT(*) AS "totalActivities",
            COUNT(*) FILTER (WHERE activity_type = 'ONCE') AS "onceActivities",
            COUNT(*) FILTER (WHERE activity_type = 'RECURRING') AS "recurringActivities"
          FROM activities
          WHERE is_active = TRUE;
          `,
        ) as Promise<ActivityAggregateRow[]>,
        this.dataSource.query(
          `
          SELECT
            COUNT(*) AS "totalCompletions",
            COUNT(*) FILTER (WHERE completed_at >= now() - interval '7 days') AS "completionsLast7Days"
          FROM activity_logs
          WHERE status = 'COMPLETED';
          `,
        ) as Promise<CompletionAggregateRow[]>,
        this.dataSource.query(
          `
          SELECT
            id,
            username,
            first_name AS "firstName",
            paternal_surname AS "paternalSurname",
            total_xp AS "totalXp",
            current_level AS "currentLevel",
            current_streak AS "currentStreak"
          FROM users
          WHERE system_role = 'USER' AND is_active = TRUE
          ORDER BY total_xp DESC, current_level DESC, username ASC
          LIMIT 5;
          `,
        ) as Promise<AdminStatsTopUser[]>,
        this.dataSource.query(
          `
          SELECT
            p.id,
            p.name,
            COUNT(DISTINCT a.id) FILTER (WHERE a.is_active = TRUE) AS "totalActivities",
            COUNT(l.id) FILTER (WHERE l.status = 'COMPLETED') AS "completedLogs"
          FROM projects p
          LEFT JOIN activities a ON a.project_id = p.id
          LEFT JOIN activity_logs l ON l.activity_id = a.id
          WHERE p.is_archived = FALSE
          GROUP BY p.id, p.name
          ORDER BY "completedLogs" DESC, "totalActivities" DESC, p.name ASC
          LIMIT 5;
          `,
        ) as Promise<AdminStatsProjectSummary[]>,
      ]);

    const u = userRows[0] ?? {};
    const p = projectRows[0] ?? {};
    const a = activityRows[0] ?? {};
    const c = completionRows[0] ?? {};

    return {
      totalUsers: Number(u.totalUsers ?? 0),
      activeUsers: Number(u.activeUsers ?? 0),
      superAdmins: Number(u.superAdmins ?? 0),
      totalProjects: Number(p.totalProjects ?? 0),
      activeProjects: Number(p.activeProjects ?? 0),
      totalActivities: Number(a.totalActivities ?? 0),
      onceActivities: Number(a.onceActivities ?? 0),
      recurringActivities: Number(a.recurringActivities ?? 0),
      totalCompletions: Number(c.totalCompletions ?? 0),
      completionsLast7Days: Number(c.completionsLast7Days ?? 0),
      totalXpAwarded: Number(u.totalXpAwarded ?? 0),
      averageLevel: Number(u.averageLevel ?? 0),
      maxStreak: Number(u.maxStreak ?? 0),
      topUsers: topUsersRows.map((row) => ({
        ...row,
        totalXp: Number(row.totalXp),
        currentLevel: Number(row.currentLevel),
        currentStreak: Number(row.currentStreak),
      })),
      topProjects: topProjectsRows.map((row) => ({
        ...row,
        totalActivities: Number(row.totalActivities),
        completedLogs: Number(row.completedLogs),
      })),
    };
  }
}
