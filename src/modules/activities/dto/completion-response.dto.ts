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
  /** Quién recibe XP y monedas: el asignado, o quien completa si no hay asignado (puede no ser quien hizo la petición). */
  beneficiaryUserId: string;
  rewardWithheld: boolean;
  /** Monedas ganadas en esta completación (0 si no hubo recompensa o se alcanzó el tope diario). */
  coinsEarned: number;
  /** Saldo de monedas del beneficiario después de esta completación. */
  coinBalance: number;
  /** Congeladores de racha gastados para cubrir días perdidos en esta completación. */
  streakFreezeUsed: number;
}

