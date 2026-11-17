import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ADMIN_MESSAGES } from '../../../common/constants/admin-messages.constant.js';
import { AdminActivityItem } from '../admin.types.js';

@Injectable()
export class AdminActivitiesService {
  constructor(private readonly dataSource: DataSource) {}

  async list(search?: string): Promise<AdminActivityItem[]> {
    const term = search?.trim() || null;
    const rows = (await this.dataSource.query(
      `
      SELECT a.id AS "activityId",
             a.title,
             a.activity_type AS "activityType",
             a.xp_reward AS "xpReward",
             a.project_id AS "projectId",
             p.name AS "projectName"
      FROM activities a
      INNER JOIN projects p ON p.id = a.project_id
      WHERE a.is_active = TRUE
        AND ($1::text IS NULL OR a.title ILIKE '%' || $1 || '%' OR p.name ILIKE '%' || $1 || '%')
      ORDER BY p.name ASC, a.title ASC
      LIMIT 100;
      `,
      [term],
    )) as AdminActivityItem[];
    return rows.map((row) => ({ ...row, xpReward: Number(row.xpReward) }));
  }

  /** Cambia el XP base de una actividad. Lo ya ganado en logs completados no se modifica. */
  async updateXp(activityId: string, xpReward: number): Promise<AdminActivityItem> {
    // Nota: con TypeORM, `UPDATE ... RETURNING` vía query() devuelve [filas, cantidad], por eso
    // se comprueba la existencia antes y se vuelve a leer después.
    const existing = (await this.dataSource.query(
      `SELECT id FROM activities WHERE id = $1 AND is_active = TRUE;`,
      [activityId],
    )) as { id: string }[];
    if (existing.length === 0) {
      throw new NotFoundException(ADMIN_MESSAGES.ACTIVITY_NOT_FOUND);
    }

    await this.dataSource.query(
      `UPDATE activities SET xp_reward = $2, updated_at = now() WHERE id = $1;`,
      [activityId, xpReward],
    );

    const rows = (await this.dataSource.query(
      `
      SELECT a.id AS "activityId",
             a.title,
             a.activity_type AS "activityType",
             a.xp_reward AS "xpReward",
             a.project_id AS "projectId",
             p.name AS "projectName"
      FROM activities a
      INNER JOIN projects p ON p.id = a.project_id
      WHERE a.id = $1;
      `,
      [activityId],
    )) as AdminActivityItem[];
    return { ...rows[0], xpReward: Number(rows[0].xpReward) };
  }
}
