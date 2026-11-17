import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DataSource } from 'typeorm';
import { AdminStatsService } from './admin-stats.service.js';

describe('AdminStatsService', () => {
  let service: AdminStatsService;
  const query = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AdminStatsService({ query } as unknown as DataSource);
  });

  it('aggregates platform metrics and normalizes numeric fields', async () => {
    query
      .mockResolvedValueOnce([
        {
          totalUsers: '10',
          activeUsers: '8',
          superAdmins: '1',
          totalXpAwarded: '2450',
          averageLevel: '3.5',
          maxStreak: '12',
        },
      ])
      .mockResolvedValueOnce([{ totalProjects: '4', activeProjects: '3' }])
      .mockResolvedValueOnce([{ totalActivities: '15', onceActivities: '9', recurringActivities: '6' }])
      .mockResolvedValueOnce([{ totalCompletions: '42', completionsLast7Days: '11' }])
      .mockResolvedValueOnce([
        {
          id: 'u1',
          username: 'ana',
          firstName: 'Ana',
          paternalSurname: 'López',
          totalXp: '800',
          currentLevel: '5',
          currentStreak: '7',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'p1',
          name: 'Core',
          totalActivities: '8',
          completedLogs: '20',
        },
      ]);

    const stats = await service.getStats();

    expect(stats).toEqual({
      totalUsers: 10,
      activeUsers: 8,
      superAdmins: 1,
      totalProjects: 4,
      activeProjects: 3,
      totalActivities: 15,
      onceActivities: 9,
      recurringActivities: 6,
      totalCompletions: 42,
      completionsLast7Days: 11,
      totalXpAwarded: 2450,
      averageLevel: 3.5,
      maxStreak: 12,
      topUsers: [
        {
          id: 'u1',
          username: 'ana',
          firstName: 'Ana',
          paternalSurname: 'López',
          totalXp: 800,
          currentLevel: 5,
          currentStreak: 7,
        },
      ],
      topProjects: [
        {
          id: 'p1',
          name: 'Core',
          totalActivities: 8,
          completedLogs: 20,
        },
      ],
    });
  });
});
