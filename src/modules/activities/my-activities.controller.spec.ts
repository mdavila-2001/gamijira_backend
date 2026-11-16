import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityType } from '../../common/enums/activity-type.enum.js';
import { RecurrenceFrequency } from '../../common/enums/recurrence-frequency.enum.js';
import { LogStatus } from '../../common/enums/log-status.enum.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { TodayActivityItem } from './dto/activity-response.dto.js';
import { MyActivitiesController } from './my-activities.controller.js';
import { ActivitiesService } from './services/activities.service.js';

describe('MyActivitiesController', () => {
  let controller: MyActivitiesController;
  let service: {
    getMyDailyActivities: ReturnType<typeof vi.fn>;
  };

  const userId = 'user-uuid-1';

  beforeEach(async () => {
    service = {
      getMyDailyActivities: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MyActivitiesController],
      providers: [
        {
          provide: ActivitiesService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<MyActivitiesController>(MyActivitiesController);
  });

  it('should delegate fetching my daily activities to ActivitiesService', async () => {
    const mockItems: TodayActivityItem[] = [
      {
        activityId: 'act-1',
        projectId: 'proj-1',
        title: 'Daily Standup',
        description: null,
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
        xpReward: 50,
        assignedTo: userId,
        assignedUsername: 'jdoe',
        logId: 'log-1',
        executionDate: '2026-11-11',
        status: LogStatus.PENDING,
        xpEarned: 0,
        completedAt: null,
      },
    ];

    service.getMyDailyActivities.mockResolvedValue(mockItems);

    const result = await controller.getMyDaily(userId, { date: '2026-11-11' });
    expect(service.getMyDailyActivities).toHaveBeenCalledWith(
      userId,
      '2026-11-11',
    );
    expect(result).toEqual(mockItems);
  });
});
