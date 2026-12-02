export const BOSS_CHEST_COINS = 60;

const DAY_MS = 86_400_000;

const addDays = (isoDate: string, days: number): string =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().split('T')[0];

/** Semana ISO (lunes a domingo, UTC) que contiene el día dado. */
export const isoWeekRange = (dayIso: string): { from: string; to: string } => {
  const dow = new Date(`${dayIso}T00:00:00Z`).getUTCDay() || 7;
  const from = addDays(dayIso, 1 - dow);
  return { from, to: addDays(from, 6) };
};

/** Días de la semana posteriores a `todayIso`: los que aún no tienen registros. */
export const remainingWeekDays = (todayIso: string, weekEndIso: string): string[] => {
  const count = Math.round((Date.parse(`${weekEndIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / DAY_MS);
  return Array.from({ length: Math.max(0, count) }, (_, i) => addDays(todayIso, i + 1));
};

export interface BossInput {
  /** Ocurrencias de la semana: las ya registradas más las que aún faltan por aparecer. */
  total: number;
  done: number;
  /** El usuario completó al menos una tarea del proyecto esta semana. */
  contributed: boolean;
  claimed: boolean;
}

export interface BossState {
  maxHp: number;
  hp: number;
  defeated: boolean;
  claimed: boolean;
  claimable: boolean;
  chestCoins: number;
}

/** Estado del Boss: cada tarea completada le quita 1 de vida. Sin tareas no hay Boss que derrotar. */
export const bossState = ({ total, done, contributed, claimed }: BossInput): BossState => {
  const hp = Math.max(0, total - done);
  const defeated = total > 0 && hp === 0;
  return {
    maxHp: total,
    hp,
    defeated,
    claimed,
    claimable: defeated && contributed && !claimed,
    chestCoins: BOSS_CHEST_COINS,
  };
};
