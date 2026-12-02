export const FOCUS_MIN_MINUTES = 5;
export const FOCUS_MAX_MINUTES = 90;
/** Cada bloque completo de 5 minutos paga 2 monedas: 25 minutos → 10 monedas. */
export const FOCUS_BLOCK_MINUTES = 5;
export const FOCUS_COINS_PER_BLOCK = 2;
/** Margen para el reloj del cliente: se puede cerrar hasta 30 s antes del final. */
export const FOCUS_TOLERANCE_MS = 30_000;

export const isValidFocusMinutes = (minutes: number): boolean =>
  Number.isInteger(minutes) && minutes >= FOCUS_MIN_MINUTES && minutes <= FOCUS_MAX_MINUTES && minutes % FOCUS_BLOCK_MINUTES === 0;

export type FocusCompletionCheck = 'OK' | 'TOO_EARLY' | 'NOT_ACTIVE';

/** El servidor decide con su propio reloj: el cliente no puede acortar el bloque. */
export const checkFocusCompletion = ({
  status,
  startedAt,
  plannedMinutes,
  now,
}: {
  status: string;
  startedAt: Date;
  plannedMinutes: number;
  now: Date;
}): FocusCompletionCheck => {
  if (status !== 'ACTIVE') return 'NOT_ACTIVE';
  const endsAt = startedAt.getTime() + plannedMinutes * 60_000;
  return now.getTime() >= endsAt - FOCUS_TOLERANCE_MS ? 'OK' : 'TOO_EARLY';
};

/** Monedas del bloque, recortadas por lo que queda del tope diario compartido con las tareas. */
export const focusReward = ({
  plannedMinutes,
  earnedToday,
  dailyCap,
}: {
  plannedMinutes: number;
  earnedToday: number;
  dailyCap: number;
}): number =>
  Math.max(0, Math.min(Math.floor(plannedMinutes / FOCUS_BLOCK_MINUTES) * FOCUS_COINS_PER_BLOCK, dailyCap - earnedToday));
