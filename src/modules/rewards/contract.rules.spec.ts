import { describe, expect, it } from 'vitest';
import { calculateContractPayout, canCreateContract, CONTRACT_STAKES, evaluateContractStatus } from './contract.rules.js';

describe('calculateContractPayout', () => {
  it('paga 1,5 veces lo apostado, redondeado hacia abajo', () => {
    expect(calculateContractPayout(40)).toBe(60);
    expect(calculateContractPayout(80)).toBe(120);
    expect(calculateContractPayout(45)).toBe(67);
    expect(calculateContractPayout(40, 2)).toBe(80);
  });
  it('siempre paga más de lo apostado en las apuestas disponibles (ganar suma)', () => {
    for (const stake of CONTRACT_STAKES) expect(calculateContractPayout(stake)).toBeGreaterThan(stake);
  });
});

describe('canCreateContract', () => {
  const base = { existingToday: false, stakeCoins: 40, coinBalance: 100 };
  it('permite sellar con saldo y sin pacto previo', () => {
    expect(canCreateContract(base)).toEqual({ ok: true });
    expect(canCreateContract({ ...base, stakeCoins: 80 })).toEqual({ ok: true });
  });
  it('un saldo exacto alcanza; uno menos no', () => {
    expect(canCreateContract({ ...base, coinBalance: 40 })).toEqual({ ok: true });
    expect(canCreateContract({ ...base, coinBalance: 39 })).toEqual({ ok: false, reason: 'INSUFFICIENT_COINS' });
  });
  it('doble apuesta el mismo día: rechazada', () => {
    expect(canCreateContract({ ...base, existingToday: true })).toEqual({ ok: false, reason: 'ALREADY_TODAY' });
  });
  it('solo valen las apuestas fijas', () => {
    for (const stake of [0, 1, 39, 41, 100, -40]) expect(canCreateContract({ ...base, stakeCoins: stake })).toEqual({ ok: false, reason: 'INVALID_STAKE' });
  });
  it('si ya hay pacto, ese motivo gana sobre los demás', () => {
    expect(canCreateContract({ existingToday: true, stakeCoins: 7, coinBalance: 0 })).toEqual({ ok: false, reason: 'ALREADY_TODAY' });
  });
});

describe('evaluateContractStatus', () => {
  const contract = { status: 'ACTIVE' as const, contractDate: '2026-12-03', targetCompletions: 3 };
  const at = (completedTodayCount: number, currentDate = '2026-12-03', c = contract) => evaluateContractStatus({ contract: c, completedTodayCount, currentDate });
  it('mismo día y sin meta: sigue activo', () => {
    expect(at(0)).toBe('ACTIVE');
    expect(at(2)).toBe('ACTIVE');
  });
  it('mismo día con la meta cumplida: ganado (listo para reclamar)', () => {
    expect(at(3)).toBe('WON');
    expect(at(9)).toBe('WON');
  });
  it('fecha vencida: perdido aunque se hubiera cumplido la meta sin reclamar', () => {
    expect(at(0, '2026-12-04')).toBe('LOST');
    expect(at(3, '2026-12-04')).toBe('LOST');
  });
  it('un pacto ya cerrado no cambia', () => {
    expect(at(0, '2026-12-03', { ...contract, status: 'LOST' as never })).toBe('LOST');
    expect(at(0, '2026-12-09', { ...contract, status: 'WON' as never })).toBe('WON');
  });
});
