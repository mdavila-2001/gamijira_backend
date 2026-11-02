import { describe, beforeEach, it, expect } from 'vitest';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { RecurrenceFrequency } from '../../../common/enums/recurrence-frequency.enum.js';
import { Activity } from '../entities/activity.entity.js';
import { RecurrenceEvaluatorService } from './recurrence-evaluator.service.js';

describe('RecurrenceEvaluatorService', () => {
  let evaluator: RecurrenceEvaluatorService;

  beforeEach(() => {
    evaluator = new RecurrenceEvaluatorService();
  });

  const createMockActivity = (partial: Partial<Activity>): Activity => {
    return {
      id: 'activity-1',
      projectId: 'project-1',
      assignedTo: null,
      title: 'Sample Activity',
      description: null,
      activityType: ActivityType.ONCE,
      recurrencePattern: null,
      dueDate: null,
      xpReward: 50,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...partial,
    };
  };

  describe('shouldExecuteOnDate with DAILY recurrence', () => {
    it('should return true for both Monday and Sunday when recurrence is DAILY', () => {
      // Given: Una actividad con activityType = RECURRING y recurrencePattern = { freq: DAILY }
      const activity = createMockActivity({
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
      });

      // When & Then: Se evalúa para lunes (2026-11-02) y domingo (2026-11-08)
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-02')).toBe(true);
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-08')).toBe(true);
    });
  });

  describe('shouldExecuteOnDate with WEEKDAYS recurrence', () => {
    it('should return true for Friday and false for Saturday when recurrence is WEEKDAYS', () => {
      // Given: Una actividad configurada con freq = WEEKDAYS
      const activity = createMockActivity({
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.WEEKDAYS },
      });

      // When & Then: Viernes 2026-11-06 (habil) vs Sabado 2026-11-07 (fin de semana)
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-06')).toBe(true);
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-07')).toBe(false);
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-08')).toBe(false); // Domingo
    });
  });

  describe('shouldExecuteOnDate with WEEKLY recurrence', () => {
    it('should return true for Monday and false for Tuesday when days = [1, 3]', () => {
      // Given: Una actividad configurada con days = [1, 3] (Lunes y Miercoles)
      const activity = createMockActivity({
        activityType: ActivityType.RECURRING,
        recurrencePattern: {
          freq: RecurrenceFrequency.WEEKLY,
          days: [1, 3],
        },
      });

      // When & Then: Lunes 2026-11-02 (dia 1) y Martes 2026-11-03 (dia 2)
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-02')).toBe(true);
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-03')).toBe(false);
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-04')).toBe(true); // Miercoles (dia 3)
    });

    it('should return false if days array is missing or empty', () => {
      const activity = createMockActivity({
        activityType: ActivityType.RECURRING,
        recurrencePattern: {
          freq: RecurrenceFrequency.WEEKLY,
          days: [],
        },
      });

      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-02')).toBe(false);
    });
  });

  describe('shouldExecuteOnDate with ONCE activityType', () => {
    it('should return true only when targetDate matches dueDate', () => {
      const activity = createMockActivity({
        activityType: ActivityType.ONCE,
        dueDate: '2026-11-15',
      });

      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-15')).toBe(true);
      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-16')).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('should return false if activity is not active', () => {
      const activity = createMockActivity({
        isActive: false,
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
      });

      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-02')).toBe(false);
    });

    it('should return false if RECURRING activity has no recurrencePattern', () => {
      const activity = createMockActivity({
        activityType: ActivityType.RECURRING,
        recurrencePattern: null,
      });

      expect(evaluator.shouldExecuteOnDate(activity, '2026-11-02')).toBe(false);
    });
  });
});

