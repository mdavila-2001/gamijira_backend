export type MasteryKey = 'CONSISTENCY' | 'EXECUTION' | 'COLLABORATION';

export const MASTERY_MAX_LEVEL = 10;
/** Tareas por nivel: del nivel L al L+1 hacen falta `5 × L²` tareas acumuladas (5, 20, 45, 80…). */
const STEP = 5;

export interface MasteryInput {
  /** Tareas completadas con recompensa de actividades recurrentes. */
  recurringCompleted: number;
  /** Tareas completadas con recompensa de actividades únicas. */
  onceCompleted: number;
  /** Tareas completadas con recompensa en proyectos de más de un miembro. */
  teamCompleted: number;
}

export interface Mastery {
  key: MasteryKey;
  label: string;
  count: number;
  level: number;
  /** Avance hacia el siguiente nivel, 0 a 100 (100 en el nivel máximo). */
  progressPercent: number;
  /** Total de tareas que abren el siguiente nivel; null en el nivel máximo. */
  nextAt: number | null;
}

const atLeast = (level: number): number => STEP * (level - 1) * (level - 1);

const levelFor = (count: number): number =>
  Math.min(MASTERY_MAX_LEVEL, 1 + Math.floor(Math.sqrt(Math.max(0, count) / STEP)));

const build = (key: MasteryKey, label: string, rawCount: number): Mastery => {
  const count = Math.max(0, Math.floor(rawCount));
  const level = levelFor(count);
  if (level >= MASTERY_MAX_LEVEL) return { key, label, count, level, progressPercent: 100, nextAt: null };
  const floor = atLeast(level);
  const ceiling = atLeast(level + 1);
  return {
    key,
    label,
    count,
    level,
    progressPercent: Math.floor(((count - floor) / (ceiling - floor)) * 100),
    nextAt: ceiling,
  };
};

/** Tres ejes derivados de trabajo real y auditable: nada se guarda, todo sale de las tareas completadas. */
export const calculateMasteries = ({ recurringCompleted, onceCompleted, teamCompleted }: MasteryInput): Mastery[] => [
  build('CONSISTENCY', 'Constancia', recurringCompleted),
  build('EXECUTION', 'Ejecución', onceCompleted),
  build('COLLABORATION', 'Colaboración', teamCompleted),
];
