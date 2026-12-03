import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ProjectRole } from '../../common/enums/project-role.enum.js';
import {
  ProjectDetailResponse,
  ProjectMemberResponse,
  UserProjectSummary,
} from './dto/project-response.dto.js';
import { AVATAR_LATERAL_SQL, AVATAR_SELECT_SQL } from '../avatar/avatar.sql.js';
import { loadoutFromRow, type EquippedItem } from '../avatar/avatar.rules.js';
import { EXCUSED_BY_REST_SQL } from '../reports/rest-day.sql.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';

interface RawProjectMemberRow {
  member_id: string;
  member_role: ProjectRole;
  joined_at: Date;
  user_id: string;
  email: string;
  username: string;
  first_name: string;
  paternal_surname: string;
  avatarConfig: unknown;
  equipped: EquippedItem[] | null;
}

interface RawProjectDetailRow {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  is_archived: boolean;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class ProjectsRepository {
  constructor(private readonly dataSource: DataSource) {}

  async getUserProjects(userId: string): Promise<UserProjectSummary[]> {
    const query = `
      SELECT 
          p.id, 
          p.name, 
          p.description, 
          p.owner_id AS "ownerId", 
          p.is_archived AS "isArchived",
          pm.role AS "myRole",
          p.created_at AS "createdAt",
          (SELECT COUNT(*)::int FROM project_members WHERE project_id = p.id) AS "membersCount",
          (
            SELECT COUNT(*)::int
            FROM activity_logs al
            INNER JOIN activities a ON a.id = al.activity_id
            WHERE a.project_id = p.id AND a.is_active = TRUE AND al.status = 'COMPLETED'
          ) AS "completedTasksCount",
          (
            SELECT COUNT(*)::int
            FROM activity_logs l
            INNER JOIN activities a ON a.id = l.activity_id
            WHERE a.project_id = p.id AND a.is_active = TRUE AND NOT ${EXCUSED_BY_REST_SQL}
          ) AS "totalTasksCount"
      FROM projects p
      INNER JOIN project_members pm ON pm.project_id = p.id
      WHERE pm.user_id = $1 AND p.is_archived = FALSE
      ORDER BY p.created_at DESC;
    `;

    return (await this.dataSource.query(query, [userId])) as UserProjectSummary[];
  }

  async findProjectByIdWithMembers(projectId: string): Promise<ProjectDetailResponse | null> {
    const projectQuery = `
      SELECT id, name, description, owner_id, is_archived, created_at, updated_at
      FROM projects
      WHERE id = $1
      LIMIT 1;
    `;

    const projectRows = (await this.dataSource.query(projectQuery, [
      projectId,
    ])) as RawProjectDetailRow[];

    if (projectRows.length === 0) {
      return null;
    }

    const row = projectRows[0];

    const membersQuery = `
      SELECT 
        pm.id AS member_id,
        pm.role AS member_role,
        pm.joined_at,
        u.id AS user_id,
        u.email,
        u.username,
        u.first_name,
        u.paternal_surname,
        ${AVATAR_SELECT_SQL}
      FROM project_members pm
      INNER JOIN users u ON u.id = pm.user_id
      ${AVATAR_LATERAL_SQL}
      WHERE pm.project_id = $1
      ORDER BY pm.joined_at ASC;
    `;

    const memberRows = (await this.dataSource.query(membersQuery, [
      projectId,
    ])) as RawProjectMemberRow[];

    const members: ProjectMemberResponse[] = memberRows.map((m) => ({
      id: m.member_id,
      projectId,
      userId: m.user_id,
      role: m.member_role,
      joinedAt: m.joined_at,
      user: {
        id: m.user_id,
        email: m.email,
        username: m.username,
        firstName: m.first_name,
        paternalSurname: m.paternal_surname,
        avatarLoadout: loadoutFromRow(m.avatarConfig, m.equipped),
      },
    }));

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      ownerId: row.owner_id,
      isArchived: row.is_archived,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      members,
    };
  }

  async checkUserExists(userId: string): Promise<boolean> {
    const query = `
      SELECT 1 FROM users WHERE id = $1 LIMIT 1;
    `;
    const result = (await this.dataSource.query(query, [userId])) as unknown[];
    return result.length > 0;
  }

  async findMemberRecord(projectId: string, userId: string): Promise<ProjectMember | null> {
    const repo = this.dataSource.getRepository(ProjectMember);
    return repo.findOne({ where: { projectId, userId } });
  }

  async addMember(
    projectId: string,
    userId: string,
    role: ProjectRole,
  ): Promise<ProjectMember> {
    const repo = this.dataSource.getRepository(ProjectMember);
    const member = repo.create({ projectId, userId, role });
    return repo.save(member);
  }

  async deleteMember(memberId: string): Promise<void> {
    const repo = this.dataSource.getRepository(ProjectMember);
    await repo.delete(memberId);
  }

  async findProjectById(projectId: string): Promise<Project | null> {
    const repo = this.dataSource.getRepository(Project);
    return repo.findOne({ where: { id: projectId } });
  }

  async saveProject(project: Project): Promise<Project> {
    const repo = this.dataSource.getRepository(Project);
    return repo.save(project);
  }
}

