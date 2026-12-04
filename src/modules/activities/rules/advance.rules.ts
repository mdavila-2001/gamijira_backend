/** Hasta cuántos días por delante se pueden ver y adelantar tareas. */
export const MAX_ADVANCE_DAYS = 7;

const DAY_MS = 86_400_000;
const toDay = (iso: string): number => Date.parse(`${iso.substring(0, 10)}T00:00:00Z`);

/** Días entre hoy y la fecha pedida (negativo si es pasada). */
export const daysAhead = (targetDate: string, today: string): number =>
  Math.round((toDay(targetDate) - toDay(today)) / DAY_MS);

/** true si la fecha queda más allá de la ventana para adelantar (las pasadas y hoy nunca lo están). */
export const isBeyondAdvanceWindow = (targetDate: string, today: string): boolean =>
  daysAhead(targetDate, today) > MAX_ADVANCE_DAYS;

/**
 * Día que cuenta para la racha y el "último día completado": el día en que de verdad se hizo.
 * Adelantar una tarea de mañana cuenta hoy; así una fecha futura nunca queda como último día completado.
 */
export const streakDayFor = (targetDate: string, today: string): string =>
  daysAhead(targetDate, today) > 0 ? today : targetDate;
