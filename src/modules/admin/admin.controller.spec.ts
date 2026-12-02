import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SystemRole } from '../../common/enums/system-role.enum.js';
import { GamificationSettingsService } from '../gamification/services/gamification-settings.service.js';
import { AdminController } from './admin.controller.js';
import { AdminActivitiesService } from './services/admin-activities.service.js';
import { AdminStatsService } from './services/admin-stats.service.js';
import { AdminUsersService } from './services/admin-users.service.js';

describe('AdminController', () => {
  let controller: AdminController;
  const users = { list: vi.fn(), adjustXp: vi.fn(), updateRole: vi.fn() };
  const activities = { list: vi.fn(), updateXp: vi.fn() };
  const settings = { get: vi.fn(), update: vi.fn() };
  const stats = { getStats: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new AdminController(
      users as unknown as AdminUsersService,
      activities as unknown as AdminActivitiesService,
      settings as unknown as GamificationSettingsService,
      stats as unknown as AdminStatsService,
    );
  });

  it('delegates user listing, XP adjustment and role changes', async () => {
    users.list.mockResolvedValue([]);
    await controller.listUsers({ search: 'ana' });
    expect(users.list).toHaveBeenCalledWith('ana');

    await controller.adjustXp('admin', 'u1', { delta: 50, reason: 'Bono' });
    expect(users.adjustXp).toHaveBeenCalledWith('admin', 'u1', 50, 'Bono');

    await controller.updateRole('admin', 'u1', { systemRole: SystemRole.SUPER_ADMIN });
    expect(users.updateRole).toHaveBeenCalledWith('admin', 'u1', SystemRole.SUPER_ADMIN);
  });

  it('delegates activity XP editing and gamification settings', async () => {
    await controller.listActivities({ search: undefined });
    expect(activities.list).toHaveBeenCalledWith(undefined);

    await controller.updateActivityXp('a1', { xpReward: 120 });
    expect(activities.updateXp).toHaveBeenCalledWith('a1', 120);

    const dto = {
      streakBonusPerDay: 0.1,
      maxStreakDays: 5,
      levelFactor: 0.2,
      coinRate: 0.5,
      dailyCoinCap: 200,
      minTaskAgeMinutes: 10,
      bossReward: 60,
    };
    await controller.updateSettings('admin', dto);
    expect(settings.update).toHaveBeenCalledWith(dto, 'admin');

    await controller.getSettings();
    expect(settings.get).toHaveBeenCalled();

    await controller.getStats();
    expect(stats.getStats).toHaveBeenCalled();
  });
});
