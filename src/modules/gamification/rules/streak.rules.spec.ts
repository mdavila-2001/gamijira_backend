import { describe, expect, it } from 'vitest';
import { bridgeStreak, missedDays } from './streak.rules.js';

describe('missedDays', () => {
  it('hoy y ayer no cuentan como perdidos', () => {
    expect(missedDays('2026-12-02', '2026-12-02')).toBe(0);
    expect(missedDays('2026-12-01', '2026-12-02')).toBe(0);
  });
  it('un salto de un día perdido es 1, de tres es 3', () => {
    expect(missedDays('2026-11-30', '2026-12-02')).toBe(1);
    expect(missedDays('2026-11-28', '2026-12-02')).toBe(3);
  });
  it('sin historial no hay días perdidos; una fecha futura tampoco', () => {
    expect(missedDays(null, '2026-12-02')).toBe(0);
    expect(missedDays('2026-12-05', '2026-12-02')).toBe(0);
  });
  it('acepta Date y cruza fin de año', () => {
    expect(missedDays(new Date('2026-12-30T22:00:00Z'), '2027-01-01')).toBe(1);
  });
});

describe('bridgeStreak', () => {
  const base = { executionDate: '2026-12-02', currentStreak: 6 };
  it('racha 6, un día perdido y un congelador: el puente cubre y gasta 1', () => {
    expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-30', freezes: 1 })).toEqual({
      freezesUsed: 1, effectiveLastCompleted: '2026-12-01',
    });
  });
  it('sin congeladores no hay puente y no se gasta nada', () => {
    expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-30', freezes: 0 })).toEqual({
      freezesUsed: 0, effectiveLastCompleted: '2026-11-30',
    });
  });
  it('dos días perdidos con un solo congelador: no alcanza y no se gasta', () => {
    expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-29', freezes: 1 }).freezesUsed).toBe(0);
  });
  it('dos días perdidos con dos congeladores: gasta los dos', () => {
    expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-29', freezes: 2 }).freezesUsed).toBe(2);
  });
  it('sin días perdidos no gasta, aunque tenga congeladores', () => {
    expect(bridgeStreak({ ...base, lastCompletedDate: '2026-12-01', freezes: 3 }).freezesUsed).toBe(0);
  });
  it('sin racha que proteger no gasta', () => {
    expect(bridgeStreak({ ...base, currentStreak: 0, lastCompletedDate: '2026-11-30', freezes: 1 }).freezesUsed).toBe(0);
  });

  describe('con día de descanso programado', () => {
    it('un día de descanso cubre el único día perdido sin gastar congeladores', () => {
      expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-30', freezes: 0, restDayOn: '2026-12-01' })).toEqual({
        freezesUsed: 0, effectiveLastCompleted: '2026-12-01',
      });
    });
    it('descanso más un congelador cubren dos días perdidos', () => {
      expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-29', freezes: 1, restDayOn: '2026-11-30' })).toEqual({
        freezesUsed: 1, effectiveLastCompleted: '2026-12-01',
      });
    });
    it('descanso sin congeladores no alcanza para dos días perdidos: se reinicia y no se gasta nada', () => {
      expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-29', freezes: 0, restDayOn: '2026-11-30' })).toEqual({
        freezesUsed: 0, effectiveLastCompleted: '2026-11-29',
      });
    });
    it('un día de descanso fuera del hueco (anterior o posterior) no cuenta', () => {
      expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-30', freezes: 0, restDayOn: '2026-11-20' }).freezesUsed).toBe(0);
      expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-30', freezes: 0, restDayOn: '2026-12-02' }).effectiveLastCompleted).toBe('2026-11-30');
    });
    it('el día de descanso no cuenta si es el mismo día de la última tarea', () => {
      expect(bridgeStreak({ ...base, lastCompletedDate: '2026-11-30', freezes: 0, restDayOn: '2026-11-30' }).effectiveLastCompleted).toBe('2026-11-30');
    });
  });
});
