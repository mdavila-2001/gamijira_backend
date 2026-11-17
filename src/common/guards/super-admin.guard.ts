import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ADMIN_MESSAGES } from '../constants/admin-messages.constant.js';
import { SystemRole } from '../enums/system-role.enum.js';

interface AuthenticatedRequest {
  user?: { userId?: string };
}

/**
 * Exige rol SUPER_ADMIN leyendo el rol vigente en la base de datos (no el del token),
 * así quitar o dar el rol surte efecto de inmediato en las rutas de administración.
 */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(private readonly dataSource: DataSource) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.user?.userId;
    if (!userId) {
      throw new ForbiddenException(ADMIN_MESSAGES.ADMIN_ONLY);
    }

    const rows = (await this.dataSource.query(
      `SELECT system_role FROM users WHERE id = $1 AND is_active = TRUE;`,
      [userId],
    )) as { system_role: SystemRole }[];

    if (rows[0]?.system_role !== SystemRole.SUPER_ADMIN) {
      throw new ForbiddenException(ADMIN_MESSAGES.ADMIN_ONLY);
    }
    return true;
  }
}
