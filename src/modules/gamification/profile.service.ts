import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { calculateMasteries, Mastery } from './rules/mastery.rules.js';

export interface ProfileSummary {
  recurringCompleted: number;
  onceCompleted: number;
  teamCompleted: number;
  masteries: Mastery[];
}

@Injectable()
export class ProfileService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Los tres contadores en una sola consulta: `COUNT ... FILTER` sobre los registros completados con
   * recompensa del usuario (así crear y completar al instante no sube la maestría). "Equipo" = proyectos
   * con más de un miembro. Ninguna fila viaja a Node.
   */
  async getSummary(userId: string): Promise<ProfileSummary> {
    const rows = (await this.dataSource.query(
      `
      WITH team_projects AS (
        SELECT project_id FROM project_members GROUP BY project_id HAVING COUNT(*) > 1
      )
      SELECT
        (COUNT(*) FILTER (WHERE a.activity_type = 'RECURRING'))::int AS "recurringCompleted",
        (COUNT(*) FILTER (WHERE a.activity_type = 'ONCE'))::int AS "onceCompleted",
        (COUNT(*) FILTER (WHERE a.project_id IN (SELECT project_id FROM team_projects)))::int AS "teamCompleted"
      FROM activity_logs l
      JOIN activities a ON a.id = l.activity_id
      WHERE l.user_id = $1 AND l.status = 'COMPLETED' AND l.xp_earned > 0;
      `,
      [userId],
    )) as { recurringCompleted: number; onceCompleted: number; teamCompleted: number }[];
    const counts = {
      recurringCompleted: Number(rows[0]?.recurringCompleted ?? 0),
      onceCompleted: Number(rows[0]?.onceCompleted ?? 0),
      teamCompleted: Number(rows[0]?.teamCompleted ?? 0),
    };
    return { ...counts, masteries: calculateMasteries(counts) };
  }
}
