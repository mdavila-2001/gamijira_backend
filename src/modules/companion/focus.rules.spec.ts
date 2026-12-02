import { describe, expect, it } from 'vitest';
import { checkFocusCompletion, focusReward, isValidFocusMinutes } from './focus.rules.js';

describe('isValidFocusMinutes', () => {
  it('acepta de 5 a 90 en pasos de 5', () => {
    for (const m of [5, 25, 50, 90]) expect(isValidFocusMinutes(m)).toBe(true);
  });
  it('rechaza fuera de rango, no múltiplos y no enteros', () => {
    for (const m of [0, 4, 7, 26, 95, 100, -5, 12.5, Number.NaN]) expect(isValidFocusMinutes(m)).toBe(false);
  });
});

describe('checkFocusCompletion', () => {
  const startedAt = new Date('2026-12-02T10:00:00Z');
  const at = (seconds: number) => new Date(startedAt.getTime() + seconds * 1000);
  const base = { status: 'ACTIVE', startedAt, plannedMinutes: 25 };

  it('antes de tiempo es demasiado pronto', () => {
    expect(checkFocusCompletion({ ...base, now: at(10 * 60) })).toBe('TOO_EARLY');
    expect(checkFocusCompletion({ ...base, now: at(25 * 60 - 31) })).toBe('TOO_EARLY');
  });
  it('con 30 s de tolerancia antes del final ya se puede cerrar', () => {
    expect(checkFocusCompletion({ ...base, now: at(25 * 60 - 30) })).toBe('OK');
    expect(checkFocusCompletion({ ...base, now: at(25 * 60 + 600) })).toBe('OK');
  });
  it('uno que ya terminó o se abandonó no se puede cerrar', () => {
    expect(checkFocusCompletion({ ...base, status: 'COMPLETED', now: at(9999) })).toBe('NOT_ACTIVE');
    expect(checkFocusCompletion({ ...base, status: 'ABANDONED', now: at(9999) })).toBe('NOT_ACTIVE');
  });
});

describe('focusReward', () => {
  it('2 monedas por cada bloque de 5 minutos: 25 min → 10', () => {
    expect(focusReward({ plannedMinutes: 25, earnedToday: 0, dailyCap: 200 })).toBe(10);
    expect(focusReward({ plannedMinutes: 5, earnedToday: 0, dailyCap: 200 })).toBe(2);
    expect(focusReward({ plannedMinutes: 90, earnedToday: 0, dailyCap: 200 })).toBe(36);
  });
  it('el tope diario recorta lo que falte y nunca es negativo', () => {
    expect(focusReward({ plannedMinutes: 25, earnedToday: 195, dailyCap: 200 })).toBe(5);
    expect(focusReward({ plannedMinutes: 25, earnedToday: 200, dailyCap: 200 })).toBe(0);
    expect(focusReward({ plannedMinutes: 25, earnedToday: 250, dailyCap: 200 })).toBe(0);
  });
});
