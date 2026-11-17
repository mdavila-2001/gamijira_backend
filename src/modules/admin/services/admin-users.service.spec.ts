import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_MESSAGES } from '../../../common/constants/admin-messages.constant.js';
import { SystemRole } from '../../../common/enums/system-role.enum.js';
import { DEFAULT_GAMIFICATION_SETTINGS } from '../../gamification/interfaces/gamification-settings.interface.js';
import { GamificationCalculatorService } from '../../gamification/services/gamification-calculator.service.js';
import { GamificationSettingsService } from '../../gamification/services/gamification-settings.service.js';
import { AdminUsersService } from './admin-users.service.js';

describe('AdminUsersService', () => {
  let service: AdminUsersService;
  let dataSource: { query: ReturnType<typeof vi.fn>; transaction: ReturnType<typeof vi.fn> };
  let manager: { query: ReturnType<typeof vi.fn> };

  const userRow = {
    id: 'u1',
    email: 'u1@test.local',
    username: 'u1',
    firstName: 'Una',
    paternalSurname: 'Prueba',
    systemRole: SystemRole.USER,
    totalXp: '150',
    currentLevel: '2',
    currentStreak: '3',
    isActive: true,
  };

  beforeEach(() => {
    manager = { query: vi.fn() };
    dataSource = {
      query: vi.fn(),
      transaction: vi.fn((cb: (m: typeof manager) => Promise<unknown>) => cb(manager)),
    };
    const settings = { get: vi.fn().mockResolvedValue(DEFAULT_GAMIFICATION_SETTINGS) };
    service = new AdminUsersService(
      dataSource as unknown as DataSource,
      new GamificationCalculatorService(),
      settings as unknown as GamificationSettingsService,
    );
  });

  describe('list', () => {
    it('lists all users (null search) with numeric stats', async () => {
      dataSource.query.mockResolvedValue([userRow]);

      const result = await service.list('  ');

      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('FROM users'), [null]);
      expect(result[0]).toMatchObject({ totalXp: 150, currentLevel: 2, currentStreak: 3 });
    });

    it('passes the trimmed search term', async () => {
      dataSource.query.mockResolvedValue([]);

      await service.list(' ana ');

      expect(dataSource.query).toHaveBeenCalledWith(expect.any(String), ['ana']);
    });
  });

  describe('adjustXp', () => {
    it('adds XP, recalculates the level and records who did it', async () => {
      manager.query
        .mockResolvedValueOnce([{ total_xp: 50 }]) // SELECT ... FOR UPDATE
        .mockResolvedValueOnce(undefined) // UPDATE users
        .mockResolvedValueOnce(undefined) // INSERT xp_adjustments
        .mockResolvedValueOnce([userRow]); // SELECT user

      const result = await service.adjustXp('admin-1', 'u1', 100, 'Bono por entrega');

      // 150 XP => nivel floor(0.1 * sqrt(150)) + 1 = 2
      expect(manager.query).toHaveBeenNthCalledWith(2, expect.stringContaining('UPDATE users'), [
        'u1',
        150,
        2,
      ]);
      expect(manager.query).toHaveBeenNthCalledWith(
        3,
        expect.stringContaining('INSERT INTO xp_adjustments'),
        ['u1', 'admin-1', 100, 'Bono por entrega'],
      );
      expect(result.totalXp).toBe(150);
    });

    it('never lets XP go below 0 and records the applied delta', async () => {
      manager.query
        .mockResolvedValueOnce([{ total_xp: 30 }])
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce([{ ...userRow, totalXp: 0, currentLevel: 1 }]);

      await service.adjustXp('admin-1', 'u1', -100, 'Corrección');

      expect(manager.query).toHaveBeenNthCalledWith(2, expect.any(String), ['u1', 0, 1]);
      expect(manager.query).toHaveBeenNthCalledWith(3, expect.any(String), [
        'u1',
        'admin-1',
        -30,
        'Corrección',
      ]);
    });

    it('rejects removing XP from a user that has none', async () => {
      manager.query.mockResolvedValueOnce([{ total_xp: 0 }]);

      await expect(service.adjustXp('admin-1', 'u1', -5, 'Corrección')).rejects.toThrow(
        new BadRequestException(ADMIN_MESSAGES.NO_XP_TO_REMOVE),
      );
    });

    it('fails with NotFound for an unknown user', async () => {
      manager.query.mockResolvedValueOnce([]);

      await expect(service.adjustXp('admin-1', 'nope', 10, 'Bono')).rejects.toThrow(
        new NotFoundException(ADMIN_MESSAGES.USER_NOT_FOUND),
      );
    });
  });

  describe('updateRole', () => {
    it('does not let an admin change their own role', async () => {
      await expect(service.updateRole('u1', 'u1', SystemRole.USER)).rejects.toThrow(
        new ForbiddenException(ADMIN_MESSAGES.CANNOT_CHANGE_OWN_ROLE),
      );
      expect(dataSource.query).not.toHaveBeenCalled();
    });

    it('updates the role of another user and returns the fresh row', async () => {
      dataSource.query
        .mockResolvedValueOnce([{ id: 'u1' }]) // existe
        .mockResolvedValueOnce([[], 1]) // UPDATE: TypeORM devuelve [filas, cantidad]
        .mockResolvedValueOnce([{ ...userRow, systemRole: SystemRole.SUPER_ADMIN }]);

      const result = await service.updateRole('admin-1', 'u1', SystemRole.SUPER_ADMIN);

      expect(dataSource.query).toHaveBeenNthCalledWith(2, expect.stringContaining('UPDATE users'), [
        'u1',
        SystemRole.SUPER_ADMIN,
      ]);
      expect(result.systemRole).toBe(SystemRole.SUPER_ADMIN);
    });

    it('fails with NotFound for an unknown user without updating anything', async () => {
      dataSource.query.mockResolvedValue([]);

      await expect(service.updateRole('admin-1', 'nope', SystemRole.USER)).rejects.toThrow(
        new NotFoundException(ADMIN_MESSAGES.USER_NOT_FOUND),
      );
      expect(dataSource.query).toHaveBeenCalledTimes(1);
    });
  });
});
