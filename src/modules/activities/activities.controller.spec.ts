import { Test, TestingModule } from '@nestjs/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { ActivityType } from '../../common/enums/activity-type.enum.js';
import { RecurrenceFrequency } from '../../common/enums/recurrence-frequency.enum.js';
import { LogStatus } from '../../common/enums/log-status.enum.js';
import { SystemRole } from '../../common/enums/system-role.enum.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { ActivitiesController } from './activities.controller.js';
import { TodayActivityItem } from './dto/activity-response.dto.js';
import { CompleteActivityDto } from './dto/complete-activity.dto.js';
import { CompletionResponseDto } from './dto/completion-response.dto.js';
import { CreateActivityDto } from './dto/create-activity.dto.js';
import { UpdateActivityDto } from './dto/update-activity.dto.js';
import { Activity } from './entities/activity.entity.js';
import { ActivitiesService } from './services/activities.service.js';

describe('ActivitiesController', () => {
  let controller: ActivitiesController;
  let service: {
    createActivity: ReturnType<typeof vi.fn>;
    updateActivity: ReturnType<typeof vi.fn>;
    getTodayActivities: ReturnType<typeof vi.fn>;
    listProjectActivities: ReturnType<typeof vi.fn>;
    completeActivity: ReturnType<typeof vi.fn>;
    updateActivityStatus: ReturnType<typeof vi.fn>;
  };

  const projectId = '123e4567-e89b-12d3-a456-426614174000';
  const activityId = '789e4567-e89b-12d3-a456-426614174111';
  const userId = 'user-uuid-1';

  beforeEach(async () => {
    service = {
      createActivity: vi.fn(),
      updateActivity: vi.fn(),
      getTodayActivities: vi.fn(),
      listProjectActivities: vi.fn(),
      completeActivity: vi.fn(),
      updateActivityStatus: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ActivitiesController],
      providers: [
        {
          provide: ActivitiesService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(ProjectRoleGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ActivitiesController>(ActivitiesController);
  });

  describe('update', () => {
    it('should delegate activity update to ActivitiesService', async () => {
      const dto: UpdateActivityDto = {
        title: 'Updated PR Review',
        activityType: ActivityType.ONCE,
        dueDate: '2026-11-08',
      };

      const mockActivity: Activity = {
        id: activityId,
        projectId,
        assignedTo: null,
        title: 'Updated PR Review',
        description: null,
        activityType: ActivityType.ONCE,
        recurrencePattern: null,
        dueDate: '2026-11-08',
        xpReward: 50,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      service.updateActivity.mockResolvedValue(mockActivity);

      const result = await controller.update(projectId, activityId, SystemRole.USER, dto);
      expect(service.updateActivity).toHaveBeenCalledWith(
        projectId,
        activityId,
        dto,
        SystemRole.USER,
      );
      expect(result).toEqual(mockActivity);
    });
  });

  describe('updateStatus', () => {
    it('should delegate the status change to ActivitiesService', async () => {
      const response = {
        logId: 'log-1',
        activityId,
        status: LogStatus.IN_REVIEW,
        executionDate: '2026-11-02',
      };
      service.updateActivityStatus.mockResolvedValue(response);

      const dto = { status: LogStatus.IN_REVIEW } as const;
      const result = await controller.updateStatus(projectId, activityId, userId, dto);

      expect(result).toEqual(response);
      expect(service.updateActivityStatus).toHaveBeenCalledWith(projectId, activityId, userId, dto);
    });
  });

  describe('listAll', () => {
    it('should delegate the full activity listing to ActivitiesService', async () => {
      service.listProjectActivities.mockResolvedValue([]);

      const result = await controller.listAll(projectId);

      expect(service.listProjectActivities).toHaveBeenCalledWith(projectId);
      expect(result).toEqual([]);
    });
  });

  describe('create', () => {
    it('should delegate activity creation to ActivitiesService', async () => {
      const dto: CreateActivityDto = {
        title: 'Review PRs',
        activityType: ActivityType.ONCE,
        dueDate: '2026-11-05',
        xpReward: 50,
      };

      const mockActivity: Activity = {
        id: 'act-1',
        projectId,
        assignedTo: null,
        title: dto.title,
        description: null,
        activityType: ActivityType.ONCE,
        recurrencePattern: null,
        dueDate: dto.dueDate ?? null,
        xpReward: 50,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      service.createActivity.mockResolvedValue(mockActivity);

      const result = await controller.create(projectId, SystemRole.USER, dto);
      expect(service.createActivity).toHaveBeenCalledWith(projectId, dto, SystemRole.USER);
      expect(result).toEqual(mockActivity);
    });
  });

  describe('getToday', () => {
    it('should delegate fetching today activities to ActivitiesService', async () => {
      const mockItems: TodayActivityItem[] = [
        {
          activityId: 'act-1',
          title: 'Morning Sync',
          description: null,
          activityType: ActivityType.RECURRING,
          recurrencePattern: { freq: RecurrenceFrequency.DAILY },
          xpReward: 50,
          assignedTo: null,
          assignedUsername: null,
          logId: 'log-1',
          executionDate: '2026-11-02',
          status: LogStatus.PENDING,
          xpEarned: 0,
          completedAt: null,
        },
      ];

      service.getTodayActivities.mockResolvedValue(mockItems);

      const result = await controller.getToday(projectId, { date: '2026-11-02' });
      expect(service.getTodayActivities).toHaveBeenCalledWith(projectId, '2026-11-02');
      expect(result).toEqual(mockItems);
    });
  });

  describe('complete', () => {
    it('should delegate completeActivity to ActivitiesService and return response', async () => {
      const dto: CompleteActivityDto = { executionDate: '2026-11-02' };
      const mockResponse: CompletionResponseDto = {
        logId: 'log-1',
        activityId,
        status: LogStatus.COMPLETED,
        xpEarned: 110,
        baseXp: 100,
        streakMultiplier: 1.1,
        currentStreak: 2,
        newTotalXp: 200,
        currentLevel: 2,
        levelUp: true,
        completedAt: new Date(),
        beneficiaryUserId: 'user-1',
        rewardWithheld: false,
        coinsEarned: 55,
        coinBalance: 55,
        streakFreezeUsed: 0,
      };

      service.completeActivity.mockResolvedValue(mockResponse);

      const result = await controller.complete(projectId, activityId, userId, dto);
      expect(service.completeActivity).toHaveBeenCalledWith(
        projectId,
        activityId,
        userId,
        dto,
      );
      expect(result).toEqual(mockResponse);
    });
  });
});

