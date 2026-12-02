export interface CoinsForCompletionInput {
  /** XP realmente ganado en esta completación (ya con el multiplicador de racha). */
  earnedXp: number;
  /** Monedas por XP ganado (regla `coinRate`). */
  coinRate: number;
  /** Monedas ya ganadas hoy (UTC) por tareas y enfoque. */
  earnedToday: number;
  /** Tope diario de monedas (regla `dailyCoinCap`). */
  dailyCap: number;
}

/**
 * Monedas que paga una completación: `floor(xp × tasa)` recortado por lo que
 * queda del tope diario. Nunca negativo, y 0 si el tope ya se agotó.
 * Función pura: el servicio solo le pasa lo que leyó de la base.
 */
export const coinsForCompletion = ({
  earnedXp,
  coinRate,
  earnedToday,
  dailyCap,
}: CoinsForCompletionInput): number =>
  Math.max(0, Math.min(Math.floor(earnedXp * coinRate), dailyCap - earnedToday));
