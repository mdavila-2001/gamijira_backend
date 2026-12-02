import { LogStatus } from '../../../common/enums/log-status.enum.js';

export class CompletionResponseDto {
  logId: string;
  activityId: string;
  status: LogStatus;
  xpEarned: number;
  baseXp: number;
  streakMultiplier: number;
  currentStreak: number;
  newTotalXp: number;
  currentLevel: number;
  levelUp: boolean;
  completedAt: Date;
  /** true si la tarea se completó sin recompensa por ser demasiado reciente (anti-farming). */
  rewardWithheld: boolean;
}

