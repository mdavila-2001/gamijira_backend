import { describe, expect, it } from 'vitest';
import { coinsForCompletion } from './economy.rules.js';

describe('coinsForCompletion', () => {
  const base = { coinRate: 0.5, earnedToday: 0, dailyCap: 200 };

  it('paga la mitad del XP ganado con la tasa por defecto (0,5)', () => {
    expect(coinsForCompletion({ ...base, earnedXp: 52 })).toBe(26);
  });

  it('redondea hacia abajo: nunca regala una moneda que no se ganó', () => {
    expect(coinsForCompletion({ ...base, earnedXp: 51 })).toBe(25);
    expect(coinsForCompletion({ ...base, earnedXp: 1 })).toBe(0);
  });

  it('el tope diario recorta lo que queda por ganar (quedan 30 y ganaría 50: paga 30)', () => {
    expect(coinsForCompletion({ ...base, earnedXp: 100, earnedToday: 170 })).toBe(30);
  });

  it('con el tope agotado o superado paga 0, nunca un valor negativo', () => {
    expect(coinsForCompletion({ ...base, earnedXp: 100, earnedToday: 200 })).toBe(0);
    expect(coinsForCompletion({ ...base, earnedXp: 100, earnedToday: 350 })).toBe(0);
  });

  it('con tasa 0 el admin desactiva las monedas', () => {
    expect(coinsForCompletion({ ...base, coinRate: 0, earnedXp: 100 })).toBe(0);
  });

  it('una completación sin XP no paga monedas', () => {
    expect(coinsForCompletion({ ...base, earnedXp: 0 })).toBe(0);
  });

  it('con tope 0 no se gana nada', () => {
    expect(coinsForCompletion({ ...base, dailyCap: 0, earnedXp: 100 })).toBe(0);
  });
});
