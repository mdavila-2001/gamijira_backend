import { describe, beforeEach, it, expect } from 'vitest';
import { GamificationCalculatorService } from './gamification-calculator.service.js';

describe('GamificationCalculatorService', () => {
  let calculator: GamificationCalculatorService;

  beforeEach(() => {
    calculator = new GamificationCalculatorService();
  });

  describe('calculateMultiplier', () => {
    it('should return 1.0 for 0 streak, 1.25 for 5 days, and cap at 1.50 for 10+ days', () => {
      // Given & When: 0 días, 5 días, 10 días y 20 días
      expect(calculator.calculateMultiplier(0)).toBe(1.0);
      expect(calculator.calculateMultiplier(5)).toBe(1.25);
      expect(calculator.calculateMultiplier(10)).toBe(1.5);
      expect(calculator.calculateMultiplier(20)).toBe(1.5);
    });
  });

  describe('calculateStreak', () => {
    it('should increment streak when lastCompletedDate was yesterday (consecutive day)', () => {
      // Given: Un usuario cuya lastCompletedDate fue ayer (2026-11-01) con currentStreak = 4
      const result = calculator.calculateStreak('2026-11-01', '2026-11-02', 4);
      // Then: calculateStreak retorna 5
      expect(result).toBe(5);
    });

    it('should maintain existing streak when another task is completed on the same date', () => {
      // Given: Un usuario cuya lastCompletedDate es hoy (2026-11-02) con currentStreak = 5
      const result = calculator.calculateStreak('2026-11-02', '2026-11-02', 5);
      // Then: calculateStreak mantiene la racha en 5
      expect(result).toBe(5);
    });

    it('should reset streak to 1 when inactivity is greater than 1 day', () => {
      // Given: lastCompletedDate fue hace 3 días (2026-10-30) con currentStreak = 12
      const result = calculator.calculateStreak('2026-10-30', '2026-11-02', 12);
      // Then: La racha se reinicia a 1
      expect(result).toBe(1);
    });

    it('should return 1 if lastCompletedDate is null (first activity ever)', () => {
      const result = calculator.calculateStreak(null, '2026-11-02', 0);
      expect(result).toBe(1);
    });

    it('should accept Date objects and parse correctly', () => {
      const dateObj = new Date('2026-11-01T15:30:00Z');
      const result = calculator.calculateStreak(dateObj, '2026-11-02', 2);
      expect(result).toBe(3);
    });
  });

  describe('calculateEarnedXp', () => {
    it('should calculate floored xp reward applying the multiplier', () => {
      expect(calculator.calculateEarnedXp(50, 1.25)).toBe(62);
      expect(calculator.calculateEarnedXp(100, 1.5)).toBe(150);
    });
  });

  describe('calculateLevel', () => {
    it('should calculate levels using exponential curve floor(0.1 * sqrt(XP)) + 1', () => {
      expect(calculator.calculateLevel(0)).toBe(1);
      expect(calculator.calculateLevel(50)).toBe(1);
      expect(calculator.calculateLevel(100)).toBe(2);
      expect(calculator.calculateLevel(400)).toBe(3);
      expect(calculator.calculateLevel(900)).toBe(4);
    });
  });

  describe('calculateGamificationProgress', () => {
    it('should return consolidated progress with levelUp flag', () => {
      const result = calculator.calculateGamificationProgress(
        '2026-11-01',
        '2026-11-02',
        1,
        100,
        90, // current Total XP
        1,  // current Level
      );

      // streak goes from 1 to 2 -> multiplier = 1 + 2*0.05 = 1.10
      // earnedXp = floor(100 * 1.10) = 110
      // newTotalXp = 90 + 110 = 200
      // newLevel = floor(0.1 * sqrt(200)) + 1 = floor(0.1 * 14.14) + 1 = 1 + 1 = 2
      // levelUp = true (2 > 1)
      expect(result.newStreak).toBe(2);
      expect(result.streakMultiplier).toBe(1.1);
      expect(result.earnedXp).toBe(110);
      expect(result.newTotalXp).toBe(200);
      expect(result.newLevel).toBe(2);
      expect(result.levelUp).toBe(true);
    });
  });
  describe('configurable rules', () => {
    const rules = { streakBonusPerDay: 0.1, maxStreakDays: 3, levelFactor: 0.2 };

    it('applies the configured streak bonus and caps it at maxStreakDays', () => {
      expect(calculator.calculateMultiplier(2, rules)).toBe(1.2);
      expect(calculator.calculateMultiplier(30, rules)).toBe(1.3);
    });

    it('uses the configured level factor', () => {
      // floor(0.2 * sqrt(100)) + 1 = 3, mientras que con el factor original sería 2
      expect(calculator.calculateLevel(100, rules)).toBe(3);
      expect(calculator.calculateLevel(100)).toBe(2);
    });

    it('calculateGamificationProgress honors the settings', () => {
      const result = calculator.calculateGamificationProgress(null, '2026-11-16', 0, 100, 0, 1, rules);

      expect(result.streakMultiplier).toBe(1.1);
      expect(result.earnedXp).toBe(110);
      expect(result.newLevel).toBe(Math.floor(0.2 * Math.sqrt(110)) + 1);
    });
  });
});

