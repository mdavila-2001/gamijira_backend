import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { ACTIVITY_MESSAGES } from '../../../common/constants/activity-messages.constant.js';
import { GAMIFICATION_MESSAGES } from '../../../common/constants/gamification-messages.constant.js';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { LogStatus } from '../../../common/enums/log-status.enum.js';
import { ProjectRole } from '../../../common/enums/project-role.enum.js';
import { RecurrenceFrequency } from '../../../common/enums/recurrence-frequency.enum.js';
import { SystemRole } from '../../../common/enums/system-role.enum.js';
import { GamificationCalculatorService } from '../../gamification/services/gamification-calculator.service.js';
import { ProjectMember } from '../../projects/entities/project-member.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { CompleteActivityDto } from '../dto/complete-activity.dto.js';
import { CreateActivityDto } from '../dto/create-activity.dto.js';
import { ActivityLog } from '../entities/activity-log.entity.js';
import { Activity } from '../entities/activity.entity.js';
import { ActivitiesService } from './activities.service.js';
import { RecurrenceEvaluatorService } from './recurrence-evaluator.service.js';

describe('ActivitiesService', () => {
  let service: ActivitiesService;
  let activityRepository: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
  };
  let dataSource: {
    query: ReturnType<typeof vi.fn>;
    transaction: ReturnType<typeof vi.fn>;
  };
  let recurrenceEvaluator: {
    shouldExecuteOnDate: ReturnType<typeof vi.fn>;
  };
  let gamificationCalculator: GamificationCalculatorService;

  const projectId = '123e4567-e89b-12d3-a456-426614174000';
  const assignedUserId = '987fcdeb-51a2-43f7-9876-543210987654';

  beforeEach(() => {
    activityRepository = {
      create: vi.fn(),
      save: vi.fn(),
      find: vi.fn(),
    };
    dataSource = {
      query: vi.fn(),
      transaction: vi.fn(),
    };
    recurrenceEvaluator = {
      shouldExecuteOnDate: vi.fn(),
    };
    gamificationCalculator = new GamificationCalculatorService();

    service = new ActivitiesService(
      activityRepository as unknown as Repository<Activity>,
      dataSource as unknown as DataSource,
      recurrenceEvaluator as unknown as RecurrenceEvaluatorService,
      gamificationCalculator,
    );
  });

  describe('createActivity', () => {
    it('should reject xpReward from a non-admin user', async () => {
      const dto: CreateActivityDto = {
        title: 'Task con XP',
        activityType: ActivityType.ONCE,
        dueDate: '2026-11-10',
        xpReward: 500,
      };

      await expect(service.createActivity(projectId, dto, SystemRole.USER)).rejects.toThrow(
        new ForbiddenException(ACTIVITY_MESSAGES.XP_REWARD_ADMIN_ONLY),
      );
      expect(activityRepository.save).not.toHaveBeenCalled();
    });

    it('should default xpReward to 50 when a non-admin user does not send it', async () => {
      const dto: CreateActivityDto = {
        title: 'Task sin XP',
        activityType: ActivityType.ONCE,
        dueDate: '2026-11-10',
      };
      activityRepository.create.mockImplementation((v: Partial<Activity>) => v);
      activityRepository.save.mockImplementation((v: Partial<Activity>) => Promise.resolve(v));

      await service.createActivity(projectId, dto, SystemRole.USER);

      expect(activityRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ xpReward: 50 }),
      );
    });

    it('should throw BadRequestException if assignedTo user is not a member of the project', async () => {
      dataSource.query.mockResolvedValue([]);

      const dto: CreateActivityDto = {
        title: 'Task 1',
        activityType: ActivityType.ONCE,
        dueDate: '2026-11-10',
        assignedTo: assignedUserId,
        xpReward: 50,
      };

      await expect(
        service.createActivity(projectId, dto, SystemRole.SUPER_ADMIN),
      ).rejects.toThrow(
        new BadRequestException(ACTIVITY_MESSAGES.ASSIGNED_USER_NOT_MEMBER),
      );
    });

    it('should create activity and immediately insert activity_log if ONCE activity is due today', async () => {
      const todayStr = service.getTodayIsoString();

      dataSource.query.mockResolvedValue([{ 1: 1 }]);

      const dto: CreateActivityDto = {
        title: 'Urgent Today Task',
        activityType: ActivityType.ONCE,
        dueDate: todayStr,
        assignedTo: assignedUserId,
        xpReward: 100,
      };

      const mockSavedActivity: Activity = {
        id: 'act-today-1',
        projectId,
        assignedTo: assignedUserId,
        title: dto.title,
        description: null,
        activityType: ActivityType.ONCE,
        recurrencePattern: null,
        dueDate: todayStr,
        xpReward: 100,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      activityRepository.create.mockReturnValue(mockSavedActivity);
      activityRepository.save.mockResolvedValue(mockSavedActivity);

      const result = await service.createActivity(projectId, dto, SystemRole.SUPER_ADMIN);

      expect(activityRepository.create).toHaveBeenCalled();
      expect(activityRepository.save).toHaveBeenCalledWith(mockSavedActivity);
      expect(result).toEqual(mockSavedActivity);

      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT (activity_id, execution_date) DO NOTHING'),
        [mockSavedActivity.id, assignedUserId, todayStr],
      );
    });
  });

  describe('getTodayActivities', () => {
    it('should idempotently instantiate logs and preserve COMPLETED status from existing records', async () => {
      const targetDate = '2026-11-02';

      const mockActivity: Activity = {
        id: 'act-recurring-1',
        projectId,
        assignedTo: assignedUserId,
        title: 'Daily Standup',
        description: null,
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
        dueDate: null,
        xpReward: 50,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      activityRepository.find.mockResolvedValue([mockActivity]);
      recurrenceEvaluator.shouldExecuteOnDate.mockReturnValue(true);

      const consolidatedRow = {
        activityId: mockActivity.id,
        title: mockActivity.title,
        description: null,
        activityType: ActivityType.RECURRING,
        xpReward: 50,
        assignedTo: assignedUserId,
        assignedUsername: 'john_dev',
        logId: 'log-uuid-1',
        executionDate: targetDate,
        status: LogStatus.COMPLETED,
        xpEarned: 50,
        completedAt: new Date('2026-11-02T10:00:00Z'),
      };

      dataSource.query
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce([consolidatedRow]);

      const result = await service.getTodayActivities(projectId, targetDate);

      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT (activity_id, execution_date) DO NOTHING'),
        [mockActivity.id, assignedUserId, targetDate],
      );

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe(LogStatus.COMPLETED);
      expect(result[0].logId).toBe('log-uuid-1');
      expect(result[0].xpEarned).toBe(50);
    });
  });

  describe('completeActivity (ACID Transaction)', () => {
    it('should throw ConflictException if the activity is already COMPLETED for the target date', async () => {
      // Given: Un log que ya tiene status = COMPLETED para hoy
      const activityId = 'act-1';
      const dto: CompleteActivityDto = { executionDate: '2026-11-02' };

      const mockActivity: Activity = {
        id: activityId,
        projectId,
        assignedTo: null,
        title: 'Task 1',
        description: null,
        activityType: ActivityType.ONCE,
        recurrencePattern: null,
        dueDate: '2026-11-02',
        xpReward: 50,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockExistingLog: ActivityLog = {
        id: 'log-1',
        activityId,
        userId: assignedUserId,
        executionDate: '2026-11-02',
        status: LogStatus.COMPLETED,
        xpEarned: 50,
        completedAt: new Date(),
        createdAt: new Date(),
      };

      const mockManager = {
        findOne: vi.fn().mockResolvedValue(mockActivity),
        createQueryBuilder: vi.fn().mockReturnValue({
          setLock: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          getOne: vi.fn().mockResolvedValue(mockExistingLog),
        }),
      } as unknown as EntityManager;

      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      // When & Then: La transacción aborta y lanza ConflictException
      await expect(
        service.completeActivity(projectId, activityId, assignedUserId, dto),
      ).rejects.toThrow(
        new ConflictException(GAMIFICATION_MESSAGES.ALREADY_COMPLETED),
      );
    });

    it('should throw ForbiddenException if user is neither assignedTo nor ProjectRole.OWNER', async () => {
      const activityId = 'act-assigned';
      const otherUser = 'other-user-uuid';
      const dto: CompleteActivityDto = { executionDate: '2026-11-02' };

      const mockActivity: Activity = {
        id: activityId,
        projectId,
        assignedTo: assignedUserId, // Asignado a otro usuario
        title: 'Assigned Task',
        description: null,
        activityType: ActivityType.ONCE,
        recurrencePattern: null,
        dueDate: '2026-11-02',
        xpReward: 50,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockMember: ProjectMember = {
        id: 'pm-1',
        projectId,
        userId: otherUser,
        role: ProjectRole.MEMBER, // Es MEMBER, no OWNER
        joinedAt: new Date(),
      };

      const mockManager = {
        findOne: vi.fn().mockImplementation((entityClass) => {
          if (entityClass === Activity) return Promise.resolve(mockActivity);
          if (entityClass === ProjectMember) return Promise.resolve(mockMember);
          return Promise.resolve(null);
        }),
      } as unknown as EntityManager;

      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      await expect(
        service.completeActivity(projectId, activityId, otherUser, dto),
      ).rejects.toThrow(
        new ForbiddenException(GAMIFICATION_MESSAGES.NOT_ASSIGNED_OR_OWNER),
      );
    });

    it('should rollback transaction if user persistence fails', async () => {
      // Given: Log en PENDING, pero el guardado del usuario falla
      const activityId = 'act-1';
      const dto: CompleteActivityDto = { executionDate: '2026-11-02' };

      const mockActivity: Activity = {
        id: activityId,
        projectId,
        assignedTo: null,
        title: 'Task 1',
        description: null,
        activityType: ActivityType.ONCE,
        recurrencePattern: null,
        dueDate: '2026-11-02',
        xpReward: 50,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockPendingLog: ActivityLog = {
        id: 'log-1',
        activityId,
        userId: assignedUserId,
        executionDate: '2026-11-02',
        status: LogStatus.PENDING,
        xpEarned: 0,
        completedAt: null,
        createdAt: new Date(),
      };

      const mockUser: User = {
        id: assignedUserId,
        email: 'user@test.com',
        username: 'user1',
        passwordHash: 'hash',
        firstName: 'John',
        middleName: null,
        paternalSurname: 'Doe',
        maternalSurname: null,
        systemRole: SystemRole.USER,
        totalXp: 0,
        currentLevel: 1,
        currentStreak: 0,
        lastCompletedDate: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      let qbCallCount = 0;
      const mockManager = {
        findOne: vi.fn().mockResolvedValue(mockActivity),
        createQueryBuilder: vi.fn().mockReturnValue({
          setLock: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          getOne: vi.fn().mockImplementation(() => {
            qbCallCount++;
            if (qbCallCount === 1) return Promise.resolve(mockPendingLog);
            return Promise.resolve(mockUser);
          }),
        }),
        save: vi.fn().mockImplementation((entityClass) => {
          if (entityClass === ActivityLog) return Promise.resolve(mockPendingLog);
          throw new Error('Database disk error when saving user');
        }),
      } as unknown as EntityManager;

      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      // When & Then: La transacción falla con la excepción del guardado de usuario
      await expect(
        service.completeActivity(projectId, activityId, assignedUserId, dto),
      ).rejects.toThrow('Database disk error when saving user');
    });

    it('should successfully complete activity and grant XP with multiplier and streak increment', async () => {
      const activityId = 'act-1';
      const dto: CompleteActivityDto = { executionDate: '2026-11-02' };

      const mockActivity: Activity = {
        id: activityId,
        projectId,
        assignedTo: null,
        title: 'Task 1',
        description: null,
        activityType: ActivityType.ONCE,
        recurrencePattern: null,
        dueDate: '2026-11-02',
        xpReward: 100,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockPendingLog: ActivityLog = {
        id: 'log-1',
        activityId,
        userId: assignedUserId,
        executionDate: '2026-11-02',
        status: LogStatus.PENDING,
        xpEarned: 0,
        completedAt: null,
        createdAt: new Date(),
      };

      const mockUser: User = {
        id: assignedUserId,
        email: 'user@test.com',
        username: 'user1',
        passwordHash: 'hash',
        firstName: 'John',
        middleName: null,
        paternalSurname: 'Doe',
        maternalSurname: null,
        systemRole: SystemRole.USER,
        totalXp: 90,
        currentLevel: 1,
        currentStreak: 1,
        lastCompletedDate: new Date('2026-11-01T10:00:00Z'), // Ayer
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      let qbCallCount = 0;
      const saveMock = vi.fn().mockImplementation((_entityClass, entity) => Promise.resolve(entity));

      const mockManager = {
        findOne: vi.fn().mockResolvedValue(mockActivity),
        createQueryBuilder: vi.fn().mockReturnValue({
          setLock: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          getOne: vi.fn().mockImplementation(() => {
            qbCallCount++;
            if (qbCallCount === 1) return Promise.resolve(mockPendingLog);
            return Promise.resolve(mockUser);
          }),
        }),
        save: saveMock,
      } as unknown as EntityManager;

      dataSource.transaction.mockImplementation(async (cb) => cb(mockManager));

      const result = await service.completeActivity(
        projectId,
        activityId,
        assignedUserId,
        dto,
      );

      // Streak incremented from 1 to 2
      // Multiplier = 1 + 2 * 0.05 = 1.10
      // Earned XP = floor(100 * 1.10) = 110
      // Total XP = 90 + 110 = 200
      // Level = floor(0.1 * sqrt(200)) + 1 = 2 (Level up!)
      expect(result).toMatchObject({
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
      });

      expect(saveMock).toHaveBeenCalledWith(ActivityLog, expect.objectContaining({
        status: LogStatus.COMPLETED,
        xpEarned: 110,
      }));

      expect(saveMock).toHaveBeenCalledWith(User, expect.objectContaining({
        totalXp: 200,
        currentLevel: 2,
        currentStreak: 2,
      }));
    });
  });

  describe('getMyDailyActivities', () => {
    it('should query user projects activities, instantiate logs and return consolidated items with projectId', async () => {
      const targetDate = '2026-11-11';
      const mockActivity: Partial<Activity> = {
        id: 'act-daily-1',
        projectId,
        assignedTo: assignedUserId,
        title: 'Daily Check',
        description: null,
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
        dueDate: null,
        xpReward: 50,
        isActive: true,
      };

      const consolidatedRow = {
        activityId: 'act-daily-1',
        projectId,
        title: 'Daily Check',
        description: null,
        activityType: ActivityType.RECURRING,
        xpReward: 50,
        assignedTo: assignedUserId,
        assignedUsername: 'john_dev',
        logId: 'log-uuid-daily-1',
        executionDate: targetDate,
        status: LogStatus.PENDING,
        xpEarned: 0,
        completedAt: null,
      };

      recurrenceEvaluator.shouldExecuteOnDate.mockReturnValue(true);

      dataSource.query
        .mockResolvedValueOnce([mockActivity])
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce([consolidatedRow]);

      const result = await service.getMyDailyActivities(assignedUserId, targetDate);

      expect(result).toHaveLength(1);
      expect(result[0].activityId).toBe('act-daily-1');
      expect(result[0].projectId).toBe(projectId);
      expect(result[0].status).toBe(LogStatus.PENDING);
    });
  });
});
