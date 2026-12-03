/** Apuestas fijas del pacto: dos opciones, sin escribir cifras libres. */
export const CONTRACT_STAKES: readonly number[] = [40, 80];
/** Tareas con recompensa que hay que completar el mismo día, después de sellar el pacto. */
export const CONTRACT_TARGET = 3;
/** El pago es 1,5 veces la apuesta (redondeado hacia abajo): ganar deja +50 % de lo apostado. */
export const CONTRACT_MULTIPLIER = 1.5;

export const calculateContractPayout = (stakeCoins: number, multiplier: number = CONTRACT_MULTIPLIER): number =>
  Math.floor(stakeCoins * multiplier);

export type ContractDenial = 'ALREADY_TODAY' | 'INVALID_STAKE' | 'INSUFFICIENT_COINS';
export type ContractDecision = { ok: true } | { ok: false; reason: ContractDenial };

export const CONTRACT_DENIAL_MESSAGES: Readonly<Record<ContractDenial, string>> = {
  ALREADY_TODAY: 'Ya tienes un pacto para hoy. Mañana puedes sellar otro.',
  INVALID_STAKE: 'Elige una de las apuestas disponibles.',
  INSUFFICIENT_COINS: 'No tienes monedas suficientes para esta apuesta.',
};

/** ¿Se puede sellar un pacto ahora? Función pura: recibe lo que el servicio leyó. */
export const canCreateContract = ({
  existingToday,
  stakeCoins,
  coinBalance,
  allowedStakes = CONTRACT_STAKES,
}: {
  existingToday: boolean;
  stakeCoins: number;
  coinBalance: number;
  allowedStakes?: readonly number[];
}): ContractDecision => {
  if (existingToday) return { ok: false, reason: 'ALREADY_TODAY' };
  if (!allowedStakes.includes(stakeCoins)) return { ok: false, reason: 'INVALID_STAKE' };
  if (coinBalance < stakeCoins) return { ok: false, reason: 'INSUFFICIENT_COINS' };
  return { ok: true };
};

export interface ContractFacts {
  /** Estado guardado: `ACTIVE` mientras no se haya reclamado ni vencido. */
  status: 'ACTIVE' | 'WON' | 'LOST';
  contractDate: string;
  targetCompletions: number;
}

/**
 * Estado del pacto sin E/S y con la fecha como parámetro:
 * - un pacto ya cerrado (`WON`/`LOST`) se queda como está;
 * - uno activo de un día anterior venció (`LOST`): la apuesta ya se descontó al sellarlo;
 * - uno activo de hoy que alcanzó la meta está `WON` (listo para reclamar); si no, sigue `ACTIVE`.
 */
export const evaluateContractStatus = ({
  contract,
  completedTodayCount,
  currentDate,
}: {
  contract: ContractFacts;
  completedTodayCount: number;
  currentDate: string;
}): 'ACTIVE' | 'WON' | 'LOST' => {
  if (contract.status !== 'ACTIVE') return contract.status;
  if (contract.contractDate < currentDate) return 'LOST';
  return completedTodayCount >= contract.targetCompletions ? 'WON' : 'ACTIVE';
};
