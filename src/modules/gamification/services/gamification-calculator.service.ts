import { Injectable } from '@nestjs/common';
import { GamificationCalculationResult } from '../interfaces/gamification-result.interface.js';
import {
  DEFAULT_GAMIFICATION_SETTINGS,
  GamificationSettings,
} from '../interfaces/gamification-settings.interface.js';

@Injectable()
export class GamificationCalculatorService {
  /**
   * Calcula la racha resultante evaluando la fecha de ejecución contra la última completada.
   */
  public calculateStreak(
    lastCompletedDate: string | Date | null,
    executionDateStr: string,
    currentStreak: number,
  ): number {
    if (!lastCompletedDate) {
      return 1;
    }

    const execDate = new Date(`${executionDateStr}T00:00:00Z`);

    const lastDateStr =
      typeof lastCompletedDate === 'string'
        ? lastCompletedDate.substring(0, 10)
        : lastCompletedDate.toISOString().substring(0, 10);
    const lastDate = new Date(`${lastDateStr}T00:00:00Z`);

    const diffInTime = execDate.getTime() - lastDate.getTime();
    const diffInDays = Math.round(diffInTime / (1000 * 60 * 60 * 24));

    if (diffInDays === 0) {
      return Math.max(1, currentStreak);
    }
    if (diffInDays === 1) {
      return currentStreak + 1;
    }
    return 1;
  }

  /**
   * Calcula el multiplicador de racha (máximo +50% con 10 días).
   */
  public calculateMultiplier(
    streak: number,
    settings: GamificationSettings = DEFAULT_GAMIFICATION_SETTINGS,
  ): number {
    const cappedStreak = Math.min(Math.max(0, streak), settings.maxStreakDays);
    return Number((1 + cappedStreak * settings.streakBonusPerDay).toFixed(2));
  }

  /**
   * Calcula el XP neto aplicando el multiplicador.
   */
  public calculateEarnedXp(baseXp: number, multiplier: number): number {
    return Math.floor(baseXp * multiplier);
  }

  /**
   * Curva de nivel exponencial: Level = floor(0.1 * sqrt(XP)) + 1
   */
  public calculateLevel(
    totalXp: number,
    settings: GamificationSettings = DEFAULT_GAMIFICATION_SETTINGS,
  ): number {
    if (totalXp <= 0) {
      return 1;
    }
    return Math.floor(settings.levelFactor * Math.sqrt(totalXp)) + 1;
  }

  /**
   * Realiza el cálculo consolidado de progreso.
   */
  public calculateGamificationProgress(
    lastCompletedDate: string | Date | null,
    executionDateStr: string,
    currentStreak: number,
    baseXp: number,
    currentTotalXp: number,
    currentLevel: number,
    settings: GamificationSettings = DEFAULT_GAMIFICATION_SETTINGS,
  ): GamificationCalculationResult {
    const newStreak = this.calculateStreak(lastCompletedDate, executionDateStr, currentStreak);
    const streakMultiplier = this.calculateMultiplier(newStreak, settings);
    const earnedXp = this.calculateEarnedXp(baseXp, streakMultiplier);
    const newTotalXp = currentTotalXp + earnedXp;
    const newLevel = this.calculateLevel(newTotalXp, settings);
    const levelUp = newLevel > currentLevel;

    return {
      newStreak,
      streakMultiplier,
      earnedXp,
      newTotalXp,
      newLevel,
      levelUp,
    };
  }
}

