export interface GamificationSettings {
  streakBonusPerDay: number;
  maxStreakDays: number;
  levelFactor: number;
  /** Monedas por XP ganado al completar (monedas = floor(xp × coinRate)). */
  coinRate: number;
  /** Tope de monedas por día UTC sumando tareas y enfoque. */
  dailyCoinCap: number;
  /** Una tarea única creada hace menos de estos minutos se completa sin recompensa (anti-farming). */
  minTaskAgeMinutes: number;
  /** Monedas del cofre al derrotar al Boss semanal de un proyecto. */
  bossReward: number;
}

export const DEFAULT_GAMIFICATION_SETTINGS: GamificationSettings = {
  streakBonusPerDay: 0.05,
  maxStreakDays: 10,
  levelFactor: 0.1,
  coinRate: 0.5,
  dailyCoinCap: 200,
  minTaskAgeMinutes: 10,
  bossReward: 60,
};
