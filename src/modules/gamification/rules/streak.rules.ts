const DAY_MS = 86_400_000;

const toDay = (value: string | Date): number =>
  Date.parse(`${(typeof value === 'string' ? value : value.toISOString()).substring(0, 10)}T00:00:00Z`);

/** Días completos sin completar nada entre la última tarea y hoy (0 si fue ayer, hoy o no hay historial). */
export const missedDays = (lastCompletedDate: string | Date | null, executionDate: string): number => {
  if (!lastCompletedDate) return 0;
  const diff = Math.round((toDay(executionDate) - toDay(lastCompletedDate)) / DAY_MS);
  return Math.max(0, diff - 1);
};

export interface StreakBridge {
  /** Congeladores que se gastan. */
  freezesUsed: number;
  /** Fecha desde la que se cuenta la racha: ayer, si los congeladores cubren los días perdidos. */
  effectiveLastCompleted: string | Date | null;
}

const dayBefore = (executionDate: string): string => new Date(toDay(executionDate) - DAY_MS).toISOString().substring(0, 10);

/**
 * Puente de racha: cada congelador cubre un día perdido. Si alcanzan para todos los días perdidos,
 * la racha continúa como si ayer se hubiera cumplido; si no, no se gasta ninguno y la racha se reinicia.
 * Racha 6, un día perdido, un congelador: queda en 7.
 */
export const bridgeStreak = ({
  lastCompletedDate,
  executionDate,
  currentStreak,
  freezes,
}: {
  lastCompletedDate: string | Date | null;
  executionDate: string;
  currentStreak: number;
  freezes: number;
}): StreakBridge => {
  const missed = missedDays(lastCompletedDate, executionDate);
  if (missed === 0 || currentStreak <= 0 || freezes < missed) {
    return { freezesUsed: 0, effectiveLastCompleted: lastCompletedDate };
  }
  return { freezesUsed: missed, effectiveLastCompleted: dayBefore(executionDate) };
};
