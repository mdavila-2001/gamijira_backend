import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { afterEach, describe, beforeEach, it, expect, vi } from 'vitest';
import { ACTIVITY_MESSAGES } from '../../../common/constants/activity-messages.constant.js';
import { GAMIFICATION_MESSAGES } from '../../../common/constants/gamification-messages.constant.js';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { LogStatus } from '../../../common/enums/log-status.enum.js';
import { ProjectRole } from '../../../common/enums/project-role.enum.js';
import { RecurrenceFrequency } from '../../../common/enums/recurrence-frequency.enum.js';
import { SystemRole } from '../../../common/enums/system-role.enum.js';
import { DEFAULT_GAMIFICATION_SETTINGS } from '../../gamification/interfaces/gamification-settings.interface.js';
import { WalletService } from '../../economy/wallet.service.js';
import { GamificationCalculatorService } from '../../gamification/services/gamification-calculator.service.js';
import { GamificationSettingsService } from '../../gamification/services/gamification-settings.service.js';
import { ProjectMember } from '../../projects/entities/project-member.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { CompleteActivityDto } from '../dto/complete-activity.dto.js';
import { CreateActivityDto } from '../dto/create-activity.dto.js';
import { UpdateActivityDto } from '../dto/update-activity.dto.js';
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
    findOne: ReturnType<typeof vi.fn>;
  };
  let dataSource: {
    query: ReturnType<typeof vi.fn>;
    transaction: ReturnType<typeof vi.fn>;
  };
  let recurrenceEvaluator: {
    shouldExecuteOnDate: ReturnType<typeof vi.fn>;
  };
  let gamificationCalculator: GamificationCalculatorService;
  let gamificationSettings: { get: ReturnType<typeof vi.fn> };
  let wallet: {
    earnedToday: ReturnType<typeof vi.fn>;
    credit: ReturnType<typeof vi.fn>;
  };

  const projectId = '123e4567-e89b-12d3-a456-426614174000';
  const assignedUserId = '987fcdeb-51a2-43f7-9876-543210987654';

  beforeEach(() => {
    activityRepository = {
      create: vi.fn(),
      save: vi.fn(),
      find: vi.fn(),
      findOne: vi.fn(),
    };
    dataSource = {
      query: vi.fn(),
      transaction: vi.fn(),
    };
    recurrenceEvaluator = {
      shouldExecuteOnDate: vi.fn(),
    };
    gamificationCalculator = new GamificationCalculatorService();
    gamificationSettings = { get: vi.fn().mockResolvedValue(DEFAULT_GAMIFICATION_SETTINGS) };
    wallet = {
      earnedToday: vi.fn().mockResolvedValue(0),
      credit: vi.fn().mockImplementation((_m, _u, amount: number) => Promise.resolve(amount)),
    };

    service = new ActivitiesService(
      activityRepository as unknown as Repository<Activity>,
      dataSource as unknown as DataSource,
      recurrenceEvaluator as unknown as RecurrenceEvaluatorService,
      gamificationCalculator,
      gamificationSettings as unknown as GamificationSettingsService,
      wallet as unknown as WalletService,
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

    it('should reject a WEEKLY recurrence without days, because it would never be scheduled', async () => {
      for (const days of [undefined, []]) {
        const dto: CreateActivityDto = {
          title: 'Semanal sin días',
          activityType: ActivityType.RECURRING,
          recurrencePattern: { freq: RecurrenceFrequency.WEEKLY, days },
        };

        await expect(service.createActivity(projectId, dto, SystemRole.USER)).rejects.toThrow(
          new BadRequestException(ACTIVITY_MESSAGES.WEEKLY_DAYS_REQUIRED),
        );
      }
      expect(activityRepository.save).not.toHaveBeenCalled();
    });

    it('should accept a WEEKLY recurrence with days and DAILY/WEEKDAYS without days', async () => {
      activityRepository.create.mockImplementation((v: Partial<Activity>) => v);
      activityRepository.save.mockImplementation((v: Partial<Activity>) => Promise.resolve(v));
      const patterns = [
        { freq: RecurrenceFrequency.WEEKLY, days: [1, 3] },
        { freq: RecurrenceFrequency.DAILY },
        { freq: RecurrenceFrequency.WEEKDAYS },
      ];

      for (const recurrencePattern of patterns) {
        const dto: CreateActivityDto = {
          title: 'Recurrente',
          activityType: ActivityType.RECURRING,
          recurrencePattern,
        };
        await expect(service.createActivity(projectId, dto, SystemRole.USER)).resolves.toBeDefined();
      }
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
        statusChangedAt: null,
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
        assignedTo: assignedUserId,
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
        role: ProjectRole.MEMBER,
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
        createdAt: new Date('2026-10-30T08:00:00Z'),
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
        statusChangedAt: null,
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
        coinBalance: 0,
        restDayOn: null,
        avatarConfig: { skinTone: 's2', hairStyle: 'h1', hairColor: 'c1', accentKey: 'crimson' },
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
        createdAt: new Date('2026-10-30T08:00:00Z'),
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
        statusChangedAt: null,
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
        coinBalance: 0,
        restDayOn: null,
        avatarConfig: { skinTone: 's2', hairStyle: 'h1', hairColor: 'c1', accentKey: 'crimson' },
        lastCompletedDate: '2026-11-01',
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
        lastCompletedDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        totalXp: 200,
        currentLevel: 2,
        currentStreak: 2,
      }));
    });
  });

  describe('completeActivity: monedas', () => {
    const activityId = 'act-coins';

    /** Arma una completación de una recurrente de 100 XP con racha 1 (paga 110 XP) y devuelve el resultado. */
    const complete = async (
      overrides: { activityType?: ActivityType; createdAt?: Date; coinBalance?: number } = {},
    ) => {
      const activity: Activity = {
        id: activityId,
        projectId,
        assignedTo: null,
        title: 'Con monedas',
        description: null,
        activityType: overrides.activityType ?? ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
        dueDate: null,
        xpReward: 100,
        isActive: true,
        createdAt: overrides.createdAt ?? new Date('2026-10-30T08:00:00Z'),
        updatedAt: new Date(),
      };
      const log: ActivityLog = {
        id: 'log-coins',
        activityId,
        userId: assignedUserId,
        executionDate: '2026-11-02',
        status: LogStatus.PENDING,
        xpEarned: 0,
        completedAt: null,
        statusChangedAt: null,
        createdAt: new Date(),
      };
      const user: User = {
        id: assignedUserId,
        email: 'u@t.l',
        username: 'u',
        passwordHash: 'h',
        firstName: 'U',
        middleName: null,
        paternalSurname: 'T',
        maternalSurname: null,
        systemRole: SystemRole.USER,
        totalXp: 90,
        currentLevel: 1,
        currentStreak: 1,
        coinBalance: overrides.coinBalance ?? 40,
        restDayOn: null,
        avatarConfig: { skinTone: 's2', hairStyle: 'h1', hairColor: 'c1', accentKey: 'crimson' },
        lastCompletedDate: '2026-11-01',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      let qb = 0;
      const manager = {
        findOne: vi.fn().mockResolvedValue(activity),
        createQueryBuilder: vi.fn().mockReturnValue({
          setLock: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          getOne: vi.fn().mockImplementation(() => Promise.resolve(++qb === 1 ? log : user)),
        }),
        save: vi.fn().mockImplementation((_c, e) => Promise.resolve(e)),
      } as unknown as EntityManager;
      dataSource.transaction.mockImplementation(async (cb) => cb(manager));
      return service.completeActivity(projectId, activityId, assignedUserId, { executionDate: '2026-11-02' });
    };

    it('paga floor(XP ganado × tasa) y devuelve el saldo que informa el monedero', async () => {
      wallet.credit.mockResolvedValue(95);

      const result = await complete();

      // 100 XP base con racha 2 → 110 XP; tasa 0,5 → 55 monedas
      expect(result).toMatchObject({
        xpEarned: 110,
        coinsEarned: 55,
        coinBalance: 95,
        rewardWithheld: false,
        beneficiaryUserId: assignedUserId,
      });
      expect(wallet.credit).toHaveBeenCalledWith(
        expect.anything(),
        assignedUserId,
        55,
        'EARN_TASK',
        'log-coins',
      );
    });

    it('recorta lo que queda del tope diario', async () => {
      wallet.earnedToday.mockResolvedValue(170);

      const result = await complete();

      expect(result.coinsEarned).toBe(30);
      expect(wallet.credit).toHaveBeenCalledWith(expect.anything(), assignedUserId, 30, 'EARN_TASK', 'log-coins');
    });

    it('con el tope agotado no escribe ningún movimiento y deja el saldo como estaba', async () => {
      wallet.earnedToday.mockResolvedValue(200);

      const result = await complete({ coinBalance: 40 });

      expect(result).toMatchObject({ coinsEarned: 0, coinBalance: 40 });
      expect(wallet.credit).not.toHaveBeenCalled();
    });

    it('una tarea única recién creada no paga ni toca el monedero', async () => {
      const result = await complete({ activityType: ActivityType.ONCE, createdAt: new Date() });

      expect(result).toMatchObject({ rewardWithheld: true, xpEarned: 0, coinsEarned: 0 });
      expect(wallet.earnedToday).not.toHaveBeenCalled();
      expect(wallet.credit).not.toHaveBeenCalled();
    });

    it('si el monedero falla, la transacción entera se propaga y no se devuelve éxito', async () => {
      wallet.credit.mockRejectedValue(new Error('db caída'));

      await expect(complete()).rejects.toThrow('db caída');
    });
  });

  describe('adelantar tareas de días siguientes', () => {
    // Hoy es lunes 2026-11-02 (UTC).
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-02T12:00:00Z'));
      const real = new RecurrenceEvaluatorService();
      recurrenceEvaluator.shouldExecuteOnDate.mockImplementation((a: Activity, d: string) => real.shouldExecuteOnDate(a, d));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const activityFor = (pattern: Activity['recurrencePattern']): Activity => ({
      id: 'act-ahead',
      projectId,
      assignedTo: null,
      title: 'Adelantable',
      description: null,
      activityType: ActivityType.RECURRING,
      recurrencePattern: pattern,
      dueDate: null,
      xpReward: 100,
      isActive: true,
      createdAt: new Date('2026-10-01T08:00:00Z'),
      updatedAt: new Date(),
    });

    /** Completa con racha 3 y último día ayer; devuelve el resultado y el usuario que se guardó. */
    const completeOn = async (executionDate: string, pattern: Activity['recurrencePattern'] = { freq: RecurrenceFrequency.DAILY }) => {
      const log = {
        id: 'log-ahead', activityId: 'act-ahead', userId: assignedUserId, executionDate,
        status: LogStatus.PENDING, xpEarned: 0, completedAt: null, statusChangedAt: null, createdAt: new Date(),
      } as ActivityLog;
      const user = {
        id: assignedUserId, totalXp: 500, currentLevel: 3, currentStreak: 3, coinBalance: 0,
        restDayOn: null, lastCompletedDate: '2026-11-01',
      } as User;
      let qb = 0;
      const manager = {
        findOne: vi.fn().mockResolvedValue(activityFor(pattern)),
        createQueryBuilder: vi.fn().mockReturnValue({
          setLock: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          getOne: vi.fn().mockImplementation(() => Promise.resolve(++qb === 1 ? log : user)),
        }),
        save: vi.fn().mockImplementation((_c, e) => Promise.resolve(e)),
      } as unknown as EntityManager;
      dataSource.transaction.mockImplementation(async (cb) => cb(manager));
      const result = await service.completeActivity(projectId, 'act-ahead', assignedUserId, { executionDate });
      return { result, user };
    };

    it('completar la tarea de pasado mañana cuenta para hoy: la racha sube a 4 y el último día es hoy, no el futuro', async () => {
      const { result, user } = await completeOn('2026-11-04');

      expect(result).toMatchObject({ status: LogStatus.COMPLETED, currentStreak: 4, xpEarned: 120 });
      expect(user.lastCompletedDate).toBe('2026-11-02');
    });

    it('rechaza una fecha más allá de 7 días', async () => {
      await expect(completeOn('2026-11-10')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza adelantar una ocurrencia que no está programada ese día', async () => {
      // Semanal solo los lunes (1); el miércoles 2026-11-04 no toca.
      await expect(completeOn('2026-11-04', { freq: RecurrenceFrequency.WEEKLY, days: [1] })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('las vistas del día rechazan fechas más allá de la ventana sin crear registros', async () => {
      await expect(service.getMyDailyActivities(assignedUserId, '2026-11-10')).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.getTodayActivities(projectId, '2026-11-10')).rejects.toBeInstanceOf(BadRequestException);
      expect(dataSource.query).not.toHaveBeenCalled();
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
  describe('getMyDailyActivities (unassigned activities)', () => {
    it('should create the log without a user when the activity has no assignee, so it is not credited to whoever opens the screen', async () => {
      const targetDate = '2026-11-11';
      recurrenceEvaluator.shouldExecuteOnDate.mockReturnValue(true);
      dataSource.query
        .mockResolvedValueOnce([
          { id: 'act-open', projectId, assignedTo: null, activityType: ActivityType.RECURRING },
        ])
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce([]);

      await service.getMyDailyActivities('user-who-opens-the-screen', targetDate);

      const insertCall = dataSource.query.mock.calls[1];
      expect(String(insertCall[0])).toContain('INSERT INTO activity_logs');
      expect(insertCall[1]).toEqual(['act-open', null, targetDate]);
    });
  });

  describe('ensureLogsForRange', () => {
    const buildActivity = (overrides: Partial<Activity>): Activity =>
      ({
        id: 'act-1',
        projectId,
        assignedTo: null,
        isActive: true,
        createdAt: new Date('2026-11-01T12:00:00Z'),
        ...overrides,
      }) as Activity;

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-16T03:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should insert one log per expected occurrence in a single idempotent statement', async () => {
      activityRepository.find.mockResolvedValue([
        buildActivity({ id: 'act-1', assignedTo: assignedUserId }),
      ]);
      recurrenceEvaluator.shouldExecuteOnDate.mockReturnValue(true);
      dataSource.query.mockResolvedValue(undefined);

      await service.ensureLogsForRange(projectId, '2026-11-10', '2026-11-12');

      expect(dataSource.query).toHaveBeenCalledTimes(1);
      const [sql, params] = dataSource.query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('ON CONFLICT (activity_id, execution_date) DO NOTHING');
      expect(params).toEqual([
        ['act-1', 'act-1', 'act-1'],
        [assignedUserId, assignedUserId, assignedUserId],
        ['2026-11-10', '2026-11-11', '2026-11-12'],
      ]);
    });

    it('should not create logs before the activity creation day nor after today (UTC)', async () => {
      activityRepository.find.mockResolvedValue([
        buildActivity({ createdAt: new Date('2026-11-14T08:00:00Z') }),
      ]);
      recurrenceEvaluator.shouldExecuteOnDate.mockReturnValue(true);
      dataSource.query.mockResolvedValue(undefined);

      await service.ensureLogsForRange(projectId, '2026-11-10', '2026-11-30');

      const params = (dataSource.query.mock.calls[0] as [string, unknown[]])[1];
      expect(params[2]).toEqual(['2026-11-14', '2026-11-15', '2026-11-16']);
    });

    it('should cap the backfill to 90 days before today', async () => {
      activityRepository.find.mockResolvedValue([
        buildActivity({ createdAt: new Date('2025-01-01T00:00:00Z') }),
      ]);
      recurrenceEvaluator.shouldExecuteOnDate.mockReturnValue(true);
      dataSource.query.mockResolvedValue(undefined);

      await service.ensureLogsForRange(projectId, '0000-01-01', '2026-11-16');

      const dates = (dataSource.query.mock.calls[0] as [string, unknown[]])[1][2] as string[];
      expect(dates[0]).toBe('2026-08-18');
      expect(dates.at(-1)).toBe('2026-11-16');
      expect(dates).toHaveLength(91);
    });

    it('should not query when no occurrence is expected', async () => {
      activityRepository.find.mockResolvedValue([buildActivity({})]);
      recurrenceEvaluator.shouldExecuteOnDate.mockReturnValue(false);

      await service.ensureLogsForRange(projectId, '2026-11-10', '2026-11-12');

      expect(dataSource.query).not.toHaveBeenCalled();
    });

    it('should do nothing when the whole range is in the future', async () => {
      await service.ensureLogsForRange(projectId, '2026-11-20', '2026-11-25');

      expect(activityRepository.find).not.toHaveBeenCalled();
      expect(dataSource.query).not.toHaveBeenCalled();
    });
  });

  describe('listProjectActivities', () => {
    it('should return the project activities with numeric xpReward', async () => {
      dataSource.query.mockResolvedValue([
        {
          activityId: 'act-1',
          title: 'Semanal',
          description: null,
          activityType: ActivityType.RECURRING,
          recurrencePattern: { freq: 'WEEKLY', days: [1, 3] },
          dueDate: null,
          xpReward: '75',
          assignedTo: null,
          assignedUsername: null,
          createdAt: new Date('2026-11-01T00:00:00Z'),
        },
      ]);

      const result = await service.listProjectActivities(projectId);

      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('a.project_id = $1'), [
        projectId,
      ]);
      expect(result[0].xpReward).toBe(75);
      expect(result[0].recurrencePattern).toEqual({ freq: 'WEEKLY', days: [1, 3] });
    });
  });

  describe('updateActivityStatus', () => {
    const activity = {
      id: 'act-1',
      projectId,
      assignedTo: assignedUserId,
      isActive: true,
    } as Activity;

    function mockManager(opts: { activity: Activity | null; log?: Partial<ActivityLog>; member?: Partial<ProjectMember> | null }) {
      const save = vi.fn().mockImplementation((_cls, entity) => Promise.resolve(entity));
      const manager = {
        findOne: vi.fn().mockImplementation((cls) => {
          if (cls === Activity) return Promise.resolve(opts.activity);
          return Promise.resolve(opts.member ?? null);
        }),
        createQueryBuilder: vi.fn().mockReturnValue({
          setLock: vi.fn().mockReturnThis(),
          where: vi.fn().mockReturnThis(),
          getOne: vi.fn().mockResolvedValue(opts.log ?? null),
        }),
        create: vi.fn().mockImplementation((_cls, e) => e),
        save,
      } as unknown as EntityManager;
      dataSource.transaction.mockImplementation(async (cb) => cb(manager));
      return save;
    }

    it('moves a pending log to IN_REVIEW without touching XP', async () => {
      const log = { id: 'log-1', status: LogStatus.PENDING, executionDate: '2026-11-02' };
      const save = mockManager({ activity, log });

      const result = await service.updateActivityStatus(projectId, 'act-1', assignedUserId, {
        status: LogStatus.IN_REVIEW,
        executionDate: '2026-11-02',
      });

      expect(result).toEqual({
        logId: 'log-1',
        activityId: 'act-1',
        status: LogStatus.IN_REVIEW,
        executionDate: '2026-11-02',
      });
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('rejects moving a COMPLETED log', async () => {
      mockManager({
        activity,
        log: { id: 'log-1', status: LogStatus.COMPLETED, executionDate: '2026-11-02' },
      });

      await expect(
        service.updateActivityStatus(projectId, 'act-1', assignedUserId, {
          status: LogStatus.PENDING,
        }),
      ).rejects.toThrow(GAMIFICATION_MESSAGES.COMPLETED_STATUS_LOCKED);
    });

    it('rejects a non-owner moving an activity assigned to someone else', async () => {
      mockManager({
        activity,
        log: { id: 'log-1', status: LogStatus.PENDING, executionDate: '2026-11-02' },
        member: { role: ProjectRole.MEMBER },
      });

      await expect(
        service.updateActivityStatus(projectId, 'act-1', 'other-user', {
          status: LogStatus.IN_PROGRESS,
        }),
      ).rejects.toThrow(GAMIFICATION_MESSAGES.NOT_ASSIGNED_OR_OWNER);
    });

    it('throws NotFound when the activity is not in the project', async () => {
      mockManager({ activity: null });

      await expect(
        service.updateActivityStatus(projectId, 'nope', assignedUserId, {
          status: LogStatus.IN_PROGRESS,
        }),
      ).rejects.toThrow(GAMIFICATION_MESSAGES.ACTIVITY_NOT_IN_PROJECT);
    });
  });

  describe('updateActivity', () => {
    const existingActivity: Activity = {
      id: 'act-edit-1',
      projectId,
      assignedTo: null,
      title: 'Título original',
      description: 'Descripción original',
      activityType: ActivityType.ONCE,
      recurrencePattern: null,
      dueDate: '2026-12-10',
      xpReward: 50,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('should update activity and insert today log idempotently when it executes today', async () => {
      const todayStr = service.getTodayIsoString();
      const dto: UpdateActivityDto = {
        title: 'Título actualizado',
        description: '   ',
        activityType: ActivityType.ONCE,
        dueDate: todayStr,
        assignedTo: assignedUserId,
      };

      activityRepository.findOne.mockResolvedValue(existingActivity);
      dataSource.query
        .mockResolvedValueOnce([{ '?column?': 1 }])
        .mockResolvedValueOnce(undefined);
      activityRepository.save.mockImplementation((entity: Activity) => Promise.resolve(entity));
      recurrenceEvaluator.shouldExecuteOnDate.mockReturnValue(true);

      const result = await service.updateActivity(
        projectId,
        'act-edit-1',
        dto,
        SystemRole.USER,
      );

      expect(result.title).toBe('Título actualizado');
      expect(result.description).toBeNull();
      expect(result.dueDate).toBe(todayStr);
      expect(result.assignedTo).toBe(assignedUserId);
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT (activity_id, execution_date) DO NOTHING'),
        ['act-edit-1', assignedUserId, todayStr],
      );
    });

    it('should reject xpReward update from non-admin users', async () => {
      await expect(
        service.updateActivity(
          projectId,
          'act-edit-1',
          { xpReward: 200 },
          SystemRole.USER,
        ),
      ).rejects.toThrow(new ForbiddenException(ACTIVITY_MESSAGES.XP_REWARD_ADMIN_ONLY));
      expect(activityRepository.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when activity does not exist in project', async () => {
      activityRepository.findOne.mockResolvedValue(null);

      await expect(
        service.updateActivity(projectId, 'missing-id', { title: 'Nuevo' }, SystemRole.USER),
      ).rejects.toThrow(new NotFoundException(GAMIFICATION_MESSAGES.ACTIVITY_NOT_IN_PROJECT));
    });

    it('should reject switching to ONCE without dueDate or WEEKLY without days', async () => {
      activityRepository.findOne.mockResolvedValue(
        Object.assign(new Activity(), existingActivity, {
          activityType: ActivityType.RECURRING,
          recurrencePattern: { freq: RecurrenceFrequency.DAILY },
          dueDate: null,
        }),
      );

      await expect(
        service.updateActivity(
          projectId,
          'act-edit-1',
          { activityType: ActivityType.ONCE, dueDate: null },
          SystemRole.USER,
        ),
      ).rejects.toThrow(new BadRequestException(ACTIVITY_MESSAGES.DUE_DATE_REQUIRED));

      await expect(
        service.updateActivity(
          projectId,
          'act-edit-1',
          {
            activityType: ActivityType.RECURRING,
            recurrencePattern: { freq: RecurrenceFrequency.WEEKLY, days: [] },
          },
          SystemRole.USER,
        ),
      ).rejects.toThrow(new BadRequestException(ACTIVITY_MESSAGES.WEEKLY_DAYS_REQUIRED));
    });

    it('should reject assigning a user who is not a project member', async () => {
      activityRepository.findOne.mockResolvedValue(existingActivity);
      dataSource.query.mockResolvedValueOnce([]);

      await expect(
        service.updateActivity(
          projectId,
          'act-edit-1',
          { assignedTo: 'non-member-id' },
          SystemRole.USER,
        ),
      ).rejects.toThrow(new BadRequestException(ACTIVITY_MESSAGES.ASSIGNED_USER_NOT_MEMBER));
    });
  });
});
