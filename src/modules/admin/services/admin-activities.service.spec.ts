import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_MESSAGES } from '../../../common/constants/admin-messages.constant.js';
import { AdminActivitiesService } from './admin-activities.service.js';

describe('AdminActivitiesService', () => {
  let service: AdminActivitiesService;
  let dataSource: { query: ReturnType<typeof vi.fn> };

  const row = {
    activityId: 'a1',
    title: 'Diaria',
    activityType: 'RECURRING',
    xpReward: '75',
    projectId: 'p1',
    projectName: 'Proyecto',
  };

  beforeEach(() => {
    dataSource = { query: vi.fn() };
    service = new AdminActivitiesService(dataSource as unknown as DataSource);
  });

  it('lists active activities of every project with numeric XP', async () => {
    dataSource.query.mockResolvedValue([row]);

    const result = await service.list('dia');

    expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('a.is_active = TRUE'), [
      'dia',
    ]);
    expect(result[0].xpReward).toBe(75);
  });

  it('updates the XP of an active activity', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ id: 'a1' }]) // existe y está activa
      .mockResolvedValueOnce([[], 1]) // UPDATE: TypeORM devuelve [filas, cantidad]
      .mockResolvedValueOnce([{ ...row, xpReward: 200 }]);

    const result = await service.updateXp('a1', 200);

    expect(dataSource.query).toHaveBeenNthCalledWith(2, expect.stringContaining('SET xp_reward'), [
      'a1',
      200,
    ]);
    expect(result.xpReward).toBe(200);
  });

  it('fails with NotFound when the activity does not exist or is inactive', async () => {
    dataSource.query.mockResolvedValue([]);

    await expect(service.updateXp('nope', 100)).rejects.toThrow(
      new NotFoundException(ADMIN_MESSAGES.ACTIVITY_NOT_FOUND),
    );
    expect(dataSource.query).toHaveBeenCalledTimes(1);
  });
});
