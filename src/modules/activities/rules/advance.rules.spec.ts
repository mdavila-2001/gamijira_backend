import { describe, expect, it } from 'vitest';
import { daysAhead, isBeyondAdvanceWindow, MAX_ADVANCE_DAYS, streakDayFor } from './advance.rules.js';

describe('daysAhead', () => {
  it('cuenta días enteros en UTC, también hacia atrás y cruzando fin de año', () => {
    expect(daysAhead('2026-12-04', '2026-12-04')).toBe(0);
    expect(daysAhead('2026-12-05', '2026-12-04')).toBe(1);
    expect(daysAhead('2026-12-01', '2026-12-04')).toBe(-3);
    expect(daysAhead('2027-01-02', '2026-12-30')).toBe(3);
  });
});

describe('isBeyondAdvanceWindow', () => {
  it(`permite hasta ${MAX_ADVANCE_DAYS} días por delante, no uno más`, () => {
    expect(isBeyondAdvanceWindow('2026-12-11', '2026-12-04')).toBe(false);
    expect(isBeyondAdvanceWindow('2026-12-12', '2026-12-04')).toBe(true);
  });
  it('hoy y las fechas pasadas no quedan fuera de la ventana', () => {
    expect(isBeyondAdvanceWindow('2026-12-04', '2026-12-04')).toBe(false);
    expect(isBeyondAdvanceWindow('2026-11-01', '2026-12-04')).toBe(false);
  });
});

describe('streakDayFor', () => {
  it('una tarea adelantada cuenta para hoy', () => {
    expect(streakDayFor('2026-12-07', '2026-12-04')).toBe('2026-12-04');
  });
  it('hoy y las fechas pasadas se quedan como estaban', () => {
    expect(streakDayFor('2026-12-04', '2026-12-04')).toBe('2026-12-04');
    expect(streakDayFor('2026-12-02', '2026-12-04')).toBe('2026-12-02');
  });
});
