import { describe, expect, it } from 'vitest';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { isRewardEligible, withheldProgress } from './reward.rules.js';

describe('reward.rules', () => {
  const createdAt = new Date('2026-12-02T12:00:00Z');
  const after = (minutes: number) => new Date(createdAt.getTime() + minutes * 60_000);

  describe('isRewardEligible', () => {
    it('una tarea única completada al instante no paga (el abuso que se corrige)', () => {
      expect(
        isRewardEligible({
          activityType: ActivityType.ONCE,
          activityCreatedAt: createdAt,
          completedAt: after(0),
          minTaskAgeMinutes: 10,
        }),
      ).toBe(false);
    });

    it('una tarea única paga desde que cumple la edad mínima, ni un minuto antes', () => {
      const base = { activityType: ActivityType.ONCE, activityCreatedAt: createdAt, minTaskAgeMinutes: 10 };

      expect(isRewardEligible({ ...base, completedAt: after(9.99) })).toBe(false);
      expect(isRewardEligible({ ...base, completedAt: after(10) })).toBe(true);
    });

    it('una recurrente siempre paga, aunque se haya creado hace segundos', () => {
      expect(
        isRewardEligible({
          activityType: ActivityType.RECURRING,
          activityCreatedAt: createdAt,
          completedAt: after(0),
          minTaskAgeMinutes: 10,
        }),
      ).toBe(true);
    });

    it('con edad mínima 0 (regla desactivada por el admin) todo paga', () => {
      expect(
        isRewardEligible({
          activityType: ActivityType.ONCE,
          activityCreatedAt: createdAt,
          completedAt: after(0),
          minTaskAgeMinutes: 0,
        }),
      ).toBe(true);
    });
  });

  it('withheldProgress deja al usuario exactamente como estaba', () => {
    expect(withheldProgress({ currentStreak: 4, totalXp: 900, currentLevel: 4 })).toEqual({
      newStreak: 4,
      streakMultiplier: 1,
      earnedXp: 0,
      newTotalXp: 900,
      newLevel: 4,
      levelUp: false,
    });
  });
});
