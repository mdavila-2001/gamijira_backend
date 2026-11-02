import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { PROJECT_MESSAGES, PROJECT_ROLES_KEY } from '../constants/project-messages.constant.js';
import { ProjectRole } from '../enums/project-role.enum.js';
import { SystemRole } from '../enums/system-role.enum.js';

interface AuthenticatedRequest {
  user?: {
    userId?: string;
    systemRole?: SystemRole;
  };
  params?: Record<string, string | undefined>;
}

interface MemberRoleQueryRecord {
  role: ProjectRole;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class ProjectRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly dataSource: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<ProjectRole[] | undefined>(
      PROJECT_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.user?.userId;
    const systemRole = request.user?.systemRole;

    if (!userId) {
      throw new ForbiddenException(PROJECT_MESSAGES.NOT_PROJECT_MEMBER);
    }

    const projectId = this.extractValidProjectId(request.params);

    if (systemRole === SystemRole.SUPER_ADMIN) {
      return true;
    }

    const memberRole = await this.findMemberRole(projectId, userId);

    if (!memberRole) {
      throw new ForbiddenException(PROJECT_MESSAGES.NOT_PROJECT_MEMBER);
    }

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    if (!requiredRoles.includes(memberRole)) {
      throw new ForbiddenException(PROJECT_MESSAGES.INSUFFICIENT_PROJECT_PERMISSIONS);
    }

    return true;
  }

  private extractValidProjectId(params?: Record<string, string | undefined>): string {
    const rawId = params?.id ?? params?.projectId;

    if (!rawId || !UUID_REGEX.test(rawId)) {
      throw new BadRequestException(PROJECT_MESSAGES.INVALID_PROJECT_ID);
    }

    return rawId;
  }

  private async findMemberRole(
    projectId: string,
    userId: string,
  ): Promise<ProjectRole | null> {
    const query = `
      SELECT role
      FROM project_members
      WHERE project_id = $1 AND user_id = $2
      LIMIT 1;
    `;

    const records = (await this.dataSource.query(query, [
      projectId,
      userId,
    ])) as MemberRoleQueryRecord[];

    return records[0]?.role ?? null;
  }
}

