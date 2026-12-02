import { describe, expect, it } from 'vitest';
import { calculateMasteries, MASTERY_MAX_LEVEL } from './mastery.rules.js';

const one = (recurringCompleted: number) =>
  calculateMasteries({ recurringCompleted, onceCompleted: 0, teamCompleted: 0 })[0];

describe('calculateMasteries', () => {
  it('devuelve los tres ejes en orden y con sus nombres', () => {
    const m = calculateMasteries({ recurringCompleted: 0, onceCompleted: 0, teamCompleted: 0 });
    expect(m.map((x) => x.key)).toEqual(['CONSISTENCY', 'EXECUTION', 'COLLABORATION']);
    expect(m.map((x) => x.label)).toEqual(['Constancia', 'Ejecución', 'Colaboración']);
  });
  it('con 0 tareas es nivel 1, 0 % y el siguiente nivel abre en 5', () => {
    expect(one(0)).toMatchObject({ level: 1, progressPercent: 0, nextAt: 5, count: 0 });
  });
  it('umbrales exactos: 4 → nivel 1 (80 %), 5 → nivel 2, 19 → nivel 2, 20 → nivel 3, 45 → nivel 4', () => {
    expect(one(4)).toMatchObject({ level: 1, progressPercent: 80 });
    expect(one(5)).toMatchObject({ level: 2, progressPercent: 0, nextAt: 20 });
    expect(one(19)).toMatchObject({ level: 2 });
    expect(one(20)).toMatchObject({ level: 3, nextAt: 45 });
    expect(one(44).level).toBe(3);
    expect(one(45)).toMatchObject({ level: 4, nextAt: 80 });
  });
  it('el porcentaje es relativo al tramo del nivel (nivel 2 va de 5 a 20)', () => {
    expect(one(12)).toMatchObject({ level: 2, progressPercent: 46 }); // (12-5)/15
  });
  it('en el nivel máximo queda al 100 % y sin siguiente umbral', () => {
    const top = 5 * (MASTERY_MAX_LEVEL - 1) ** 2;
    expect(one(top)).toMatchObject({ level: MASTERY_MAX_LEVEL, progressPercent: 100, nextAt: null });
    expect(one(top * 10).level).toBe(MASTERY_MAX_LEVEL);
  });
  it('los ejes son independientes', () => {
    const m = calculateMasteries({ recurringCompleted: 5, onceCompleted: 0, teamCompleted: 20 });
    expect(m.map((x) => x.level)).toEqual([2, 1, 3]);
  });
  it('ignora valores negativos o con decimales', () => {
    expect(one(-3)).toMatchObject({ level: 1, count: 0 });
    expect(one(5.9)).toMatchObject({ count: 5, level: 2 });
  });
});
