import { BadRequestException, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { PROJECT_MESSAGES } from '../constants/project-messages.constant.js';
import { ProjectRole } from '../enums/project-role.enum.js';
import { SystemRole } from '../enums/system-role.enum.js';
import { ProjectRoleGuard } from './project-role.guard.js';

describe('ProjectRoleGuard', () => {
  let guard: ProjectRoleGuard;
  let reflector: {
    getAllAndOverride: ReturnType<typeof vi.fn>;
  };
  let dataSource: {
    query: ReturnType<typeof vi.fn>;
  };

  const validProjectId = '123e4567-e89b-12d3-a456-426614174000';
  const validUserId = '987fcdeb-51a2-43f7-9876-543210987654';

  const createMockContext = (
    user?: { userId?: string; systemRole?: SystemRole },
    params?: Record<string, string | undefined>,
  ): ExecutionContext => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          user,
          params,
        }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
  };

  beforeEach(() => {
    reflector = {
      getAllAndOverride: vi.fn(),
    };
    dataSource = {
      query: vi.fn(),
    };
    guard = new ProjectRoleGuard(
      reflector as unknown as Reflector,
      dataSource as unknown as DataSource,
    );
  });

  it('should throw ForbiddenException when user is not authenticated', async () => {
    reflector.getAllAndOverride.mockReturnValue([ProjectRole.OWNER]);
    const context = createMockContext(undefined, { id: validProjectId });

    await expect(guard.canActivate(context)).rejects.toThrow(
      new ForbiddenException(PROJECT_MESSAGES.NOT_PROJECT_MEMBER),
    );
  });

  it('should throw BadRequestException when project id is not a valid UUID', async () => {
    reflector.getAllAndOverride.mockReturnValue([ProjectRole.OWNER]);
    const context = createMockContext({ userId: validUserId }, { id: 'invalid-id' });

    await expect(guard.canActivate(context)).rejects.toThrow(
      new BadRequestException(PROJECT_MESSAGES.INVALID_PROJECT_ID),
    );
  });

  it('should allow access to SUPER_ADMIN unconditionally', async () => {
    reflector.getAllAndOverride.mockReturnValue([ProjectRole.OWNER]);
    const context = createMockContext(
      { userId: validUserId, systemRole: SystemRole.SUPER_ADMIN },
      { id: validProjectId },
    );

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('should throw ForbiddenException if user has no membership record in the project', async () => {
    reflector.getAllAndOverride.mockReturnValue([ProjectRole.OWNER]);
    dataSource.query.mockResolvedValue([]);

    const context = createMockContext(
      { userId: validUserId, systemRole: SystemRole.USER },
      { id: validProjectId },
    );

    await expect(guard.canActivate(context)).rejects.toThrow(
      new ForbiddenException(PROJECT_MESSAGES.NOT_PROJECT_MEMBER),
    );
  });

  it('should allow access when no roles are required and user is a member', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    dataSource.query.mockResolvedValue([{ role: ProjectRole.VIEWER }]);

    const context = createMockContext(
      { userId: validUserId, systemRole: SystemRole.USER },
      { id: validProjectId },
    );

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('should throw ForbiddenException when user role is not in the required roles', async () => {
    // Given: Un usuario con rol ProjectRole.MEMBER
    reflector.getAllAndOverride.mockReturnValue([ProjectRole.OWNER]);
    dataSource.query.mockResolvedValue([{ role: ProjectRole.MEMBER }]);

    const context = createMockContext(
      { userId: validUserId, systemRole: SystemRole.USER },
      { id: validProjectId },
    );

    // When & Then: El guard comprueba que MEMBER no está en [OWNER] y lanza ForbiddenException
    await expect(guard.canActivate(context)).rejects.toThrow(
      new ForbiddenException(PROJECT_MESSAGES.INSUFFICIENT_PROJECT_PERMISSIONS),
    );
  });

  it('should allow access when user role matches required roles', async () => {
    reflector.getAllAndOverride.mockReturnValue([ProjectRole.OWNER]);
    dataSource.query.mockResolvedValue([{ role: ProjectRole.OWNER }]);

    const context = createMockContext(
      { userId: validUserId, systemRole: SystemRole.USER },
      { id: validProjectId },
    );

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });
});

