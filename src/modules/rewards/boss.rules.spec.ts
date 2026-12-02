import { describe, expect, it } from 'vitest';
import { BOSS_CHEST_COINS, bossState, isoWeekRange, remainingWeekDays } from './boss.rules.js';

describe('isoWeekRange', () => {
  it('un miércoles devuelve su lunes y su domingo', () => {
    expect(isoWeekRange('2026-12-02')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });
  it('un lunes es el inicio de su propia semana', () => {
    expect(isoWeekRange('2026-11-30')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });
  it('un domingo pertenece a la semana que termina ese día', () => {
    expect(isoWeekRange('2026-12-06')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });
  it('cruza el cambio de año', () => {
    expect(isoWeekRange('2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });
});

describe('remainingWeekDays', () => {
  it('lista los días posteriores a hoy hasta el domingo', () => {
    expect(remainingWeekDays('2026-12-04', '2026-12-06')).toEqual(['2026-12-05', '2026-12-06']);
  });
  it('el domingo no queda ninguno', () => {
    expect(remainingWeekDays('2026-12-06', '2026-12-06')).toEqual([]);
  });
});

describe('bossState', () => {
  const base = { contributed: true, claimed: false };
  it('la vida es lo que falta por completar', () => {
    expect(bossState({ ...base, total: 10, done: 4 })).toMatchObject({ maxHp: 10, hp: 6, defeated: false, claimable: false });
  });
  it('derrotado cuando se completa todo, y el cofre es reclamable', () => {
    expect(bossState({ ...base, total: 5, done: 5 })).toMatchObject({ hp: 0, defeated: true, claimable: true, chestCoins: BOSS_CHEST_COINS });
  });
  it('sin tareas no hay Boss que derrotar', () => {
    expect(bossState({ ...base, total: 0, done: 0 })).toMatchObject({ defeated: false, claimable: false });
  });
  it('quien no aportó no puede abrir el cofre', () => {
    expect(bossState({ total: 3, done: 3, contributed: false, claimed: false })).toMatchObject({ defeated: true, claimable: false });
  });
  it('un cofre ya reclamado no se puede reclamar otra vez', () => {
    expect(bossState({ total: 3, done: 3, contributed: true, claimed: true })).toMatchObject({ claimable: false, claimed: true });
  });
  it('la vida nunca es negativa', () => {
    expect(bossState({ ...base, total: 2, done: 3 }).hp).toBe(0);
  });
});
