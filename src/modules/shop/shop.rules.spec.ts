import { describe, expect, it } from 'vitest';
import { ShopCategory } from './entities/shop-item.entity.js';
import { canPurchase, isEquippable, PurchasableItem } from './shop.rules.js';

describe('canPurchase', () => {
  const item = (over: Partial<PurchasableItem> = {}): PurchasableItem => ({
    category: ShopCategory.PALETTE, price: 200, minLevel: 2, maxStock: 1, isActive: true, ...over,
  });
  const base = { coinBalance: 500, level: 3, ownedQuantity: 0 };

  it('permite comprar con saldo, nivel y sin tenerlo', () => {
    expect(canPurchase({ item: item(), ...base })).toEqual({ ok: true });
  });
  it('un saldo exacto alcanza', () => {
    expect(canPurchase({ item: item(), ...base, coinBalance: 200 })).toEqual({ ok: true });
  });
  it('un peso menos no alcanza', () => {
    expect(canPurchase({ item: item(), ...base, coinBalance: 199 })).toEqual({ ok: false, reason: 'INSUFFICIENT_COINS' });
  });
  it('el nivel mínimo exacto sirve y uno menos no', () => {
    expect(canPurchase({ item: item(), ...base, level: 2 }).ok).toBe(true);
    expect(canPurchase({ item: item(), ...base, level: 1 })).toEqual({ ok: false, reason: 'LEVEL_TOO_LOW' });
  });
  it('un cosmético no se compra dos veces', () => {
    expect(canPurchase({ item: item(), ...base, ownedQuantity: 1 })).toEqual({ ok: false, reason: 'ALREADY_OWNED' });
  });
  it('un consumible se acumula hasta su tope', () => {
    const freeze = item({ category: ShopCategory.CONSUMABLE, price: 80, minLevel: 1, maxStock: 3 });
    expect(canPurchase({ item: freeze, ...base, ownedQuantity: 2 }).ok).toBe(true);
    expect(canPurchase({ item: freeze, ...base, ownedQuantity: 3 })).toEqual({ ok: false, reason: 'STOCK_FULL' });
  });
  it('un artículo retirado no se vende', () => {
    expect(canPurchase({ item: item({ isActive: false }), ...base })).toEqual({ ok: false, reason: 'INACTIVE' });
  });
  it('si falta nivel y saldo, avisa primero del nivel (lo que no se arregla ahorrando)', () => {
    expect(canPurchase({ item: item(), coinBalance: 0, level: 1, ownedQuantity: 0 })).toEqual({ ok: false, reason: 'LEVEL_TOO_LOW' });
  });
});

describe('isEquippable', () => {
  it('solo los cosméticos se equipan', () => {
    expect(isEquippable(ShopCategory.PALETTE)).toBe(true);
    expect(isEquippable(ShopCategory.TITLE)).toBe(true);
    expect(isEquippable(ShopCategory.CONSUMABLE)).toBe(false);
  });
});
