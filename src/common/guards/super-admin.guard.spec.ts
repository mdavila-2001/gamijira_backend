import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SystemRole } from '../enums/system-role.enum.js';
import { SuperAdminGuard } from './super-admin.guard.js';

describe('SuperAdminGuard', () => {
  let guard: SuperAdminGuard;
  let dataSource: { query: ReturnType<typeof vi.fn> };

  const contextFor = (user?: { userId?: string }): ExecutionContext =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    dataSource = { query: vi.fn() };
    guard = new SuperAdminGuard(dataSource as unknown as DataSource);
  });

  it('allows a user whose current role in the database is SUPER_ADMIN', async () => {
    dataSource.query.mockResolvedValue([{ system_role: SystemRole.SUPER_ADMIN }]);

    await expect(guard.canActivate(contextFor({ userId: 'u1' }))).resolves.toBe(true);
    expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('system_role'), ['u1']);
  });

  it('rejects a regular user even if the token says otherwise', async () => {
    dataSource.query.mockResolvedValue([{ system_role: SystemRole.USER }]);

    await expect(guard.canActivate(contextFor({ userId: 'u1' }))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects unknown or inactive users and requests without a user', async () => {
    dataSource.query.mockResolvedValue([]);
    await expect(guard.canActivate(contextFor({ userId: 'ghost' }))).rejects.toThrow(
      ForbiddenException,
    );
    await expect(guard.canActivate(contextFor(undefined))).rejects.toThrow(ForbiddenException);
  });
});
