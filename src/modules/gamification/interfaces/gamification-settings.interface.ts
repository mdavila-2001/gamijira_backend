/** Reglas de gamificación configurables por un administrador. */
export interface GamificationSettings {
  /** Bono de XP por cada día de racha (0.05 = +5 %). */
  streakBonusPerDay: number;
  /** Días de racha a partir de los cuales el bono deja de crecer. */
  maxStreakDays: number;
  /** Factor de la curva de niveles: nivel = floor(factor * sqrt(XP)) + 1. */
  levelFactor: number;
}

/** Valores originales del sistema; se usan al crear la configuración inicial. */
export const DEFAULT_GAMIFICATION_SETTINGS: GamificationSettings = {
  streakBonusPerDay: 0.05,
  maxStreakDays: 10,
  levelFactor: 0.1,
};
