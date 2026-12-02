import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { GamificationCalculationResult } from '../interfaces/gamification-result.interface.js';

export interface RewardEligibilityInput {
  activityType: ActivityType;
  activityCreatedAt: Date;
  completedAt: Date;
  minTaskAgeMinutes: number;
}

/**
 * Anti-farming: una tarea única recién creada no paga. Sin esta regla bastaba
 * con crear una tarea para hoy y completarla al instante para ganar XP (y monedas)
 * sin límite. Las recurrentes siempre pagan: su ocurrencia ya estaba programada.
 */
export const isRewardEligible = ({
  activityType,
  activityCreatedAt,
  completedAt,
  minTaskAgeMinutes,
}: RewardEligibilityInput): boolean =>
  activityType === ActivityType.RECURRING ||
  completedAt.getTime() - activityCreatedAt.getTime() >= minTaskAgeMinutes * 60_000;

/** Progreso de una tarea completada sin recompensa: el usuario queda exactamente igual. */
export const withheldProgress = (user: {
  currentStreak: number;
  totalXp: number;
  currentLevel: number;
}): GamificationCalculationResult => ({
  newStreak: user.currentStreak,
  streakMultiplier: 1,
  earnedXp: 0,
  newTotalXp: user.totalXp,
  newLevel: user.currentLevel,
  levelUp: false,
});
