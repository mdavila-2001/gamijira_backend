export interface GamificationSettings {
  streakBonusPerDay: number;
  maxStreakDays: number;
  levelFactor: number;
}

export const DEFAULT_GAMIFICATION_SETTINGS: GamificationSettings = {
  streakBonusPerDay: 0.05,
  maxStreakDays: 10,
  levelFactor: 0.1,
};
