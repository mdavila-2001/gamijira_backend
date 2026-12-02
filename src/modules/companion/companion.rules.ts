export type CompanionMood = 'CALM' | 'HAPPY' | 'FOCUSED' | 'TIRED' | 'RESTING';

/** Horas sin mover una tarea en curso para considerarla estancada. */
export const STAGNANT_AFTER_HOURS = 48;

export interface MoodInput {
  /** Día de descanso activo hoy (se activa en el cierre de jornada). */
  restDayActive: boolean;
  /** Tareas de hoy completadas por el usuario. */
  completedToday: number;
  /** Tareas de hoy que siguen sin completar. */
  pendingToday: number;
  /** Tareas en curso sin moverse hace más de 48 horas. */
  stagnantCount: number;
  focusActive: boolean;
}

/**
 * Ánimo de Kibo, derivado de datos existentes (sin guardarlo). Prioridad:
 * descanso (merecido o programado) > enfoque activo > cansancio > alegría > calma.
 */
export const companionMood = ({ restDayActive, completedToday, pendingToday, stagnantCount, focusActive }: MoodInput): CompanionMood => {
  const allDone = completedToday > 0 && pendingToday === 0;
  if (restDayActive || allDone) return 'RESTING';
  if (focusActive) return 'FOCUSED';
  if (stagnantCount > 0) return 'TIRED';
  if (completedToday > 0) return 'HAPPY';
  return 'CALM';
};

/** La racha está a salvo hoy si ya se cumplió algo o hay un día de descanso activo. Sin racha no hay nada que proteger. */
export const streakProtected = ({ streak, completedToday, restDayActive }: { streak: number; completedToday: number; restDayActive: boolean }): boolean =>
  streak > 0 && (completedToday > 0 || restDayActive);
