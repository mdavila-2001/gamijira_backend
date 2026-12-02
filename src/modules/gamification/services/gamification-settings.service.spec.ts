import { DataSource } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GamificationSettingsService } from './gamification-settings.service.js';

describe('GamificationSettingsService', () => {
  let service: GamificationSettingsService;
  let dataSource: { query: ReturnType<typeof vi.fn>; transaction: ReturnType<typeof vi.fn> };
  let manager: { query: ReturnType<typeof vi.fn> };

  const row = {
    streakBonusPerDay: '0.0500',
    maxStreakDays: 10,
    levelFactor: '0.1000',
    coinRate: '0.5000',
    dailyCoinCap: 200,
    minTaskAgeMinutes: 10,
    bossReward: 60,
  };

  const economy = { coinRate: 0.5, dailyCoinCap: 200, minTaskAgeMinutes: 10, bossReward: 60 };

  beforeEach(() => {
    manager = { query: vi.fn().mockResolvedValue(undefined) };
    dataSource = {
      query: vi.fn(),
      transaction: vi.fn((cb: (m: typeof manager) => Promise<unknown>) => cb(manager)),
    };
    service = new GamificationSettingsService(dataSource as unknown as DataSource);
  });

  it('get returns numeric settings from the stored row', async () => {
    dataSource.query.mockResolvedValue([row]);

    await expect(service.get()).resolves.toEqual({
      streakBonusPerDay: 0.05,
      maxStreakDays: 10,
      levelFactor: 0.1,
      coinRate: 0.5,
      dailyCoinCap: 200,
      minTaskAgeMinutes: 10,
      bossReward: 60,
    });
  });

  it('get creates the original defaults when the table is empty', async () => {
    dataSource.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce([row]);

    const result = await service.get();

    expect(dataSource.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('ON CONFLICT (id) DO NOTHING'),
      [0.05, 10, 0.1, 0.5, 200, 10, 60],
    );
    expect(result).toEqual({
      streakBonusPerDay: 0.05,
      maxStreakDays: 10,
      levelFactor: 0.1,
      coinRate: 0.5,
      dailyCoinCap: 200,
      minTaskAgeMinutes: 10,
      bossReward: 60,
    });
  });

  it('update saves the settings without touching levels when the level factor is unchanged', async () => {
    dataSource.query.mockResolvedValue([row]);

    await service.update(
      { ...economy, streakBonusPerDay: 0.1, maxStreakDays: 5, levelFactor: 0.1 },
      'admin-1',
    );

    expect(manager.query).toHaveBeenCalledTimes(1);
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE gamification_settings'),
      [0.1, 5, 0.1, 0.5, 200, 10, 60, 'admin-1'],
    );
  });

  it('update recalculates every user level when the level factor changes', async () => {
    dataSource.query.mockResolvedValue([row]);

    await service.update(
      { ...economy, streakBonusPerDay: 0.05, maxStreakDays: 10, levelFactor: 0.2 },
      'admin-1',
    );

    expect(manager.query).toHaveBeenCalledTimes(2);
    expect(manager.query).toHaveBeenLastCalledWith(
      expect.stringContaining('UPDATE users'),
      [0.2],
    );
  });
});
