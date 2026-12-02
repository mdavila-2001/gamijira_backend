import { describe, expect, it } from 'vitest';
import { ShopCategory, ShopScope } from './entities/shop-item.entity.js';
import { canCreateCustomReward, canPurchase, isEquippable, PurchasableItem } from './shop.rules.js';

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
    expect(isEquippable(ShopCategory.CUSTOM)).toBe(false);
  });
});

describe('canPurchase con recompensas propias', () => {
  const custom: PurchasableItem = { category: ShopCategory.CUSTOM, price: 150, minLevel: 1, maxStock: 1, isActive: true, scope: ShopScope.USER_CUSTOM };
  it('siempre se puede repetir: tenerla ya "canjeada" no la bloquea', () => {
    expect(canPurchase({ item: custom, coinBalance: 150, level: 1, ownedQuantity: 5 })).toEqual({ ok: true });
  });
  it('no pide nivel', () => {
    expect(canPurchase({ item: { ...custom, minLevel: 99 }, coinBalance: 150, level: 1, ownedQuantity: 0 })).toEqual({ ok: true });
  });
  it('sin saldo suficiente no se canjea', () => {
    expect(canPurchase({ item: custom, coinBalance: 149, level: 1, ownedQuantity: 0 })).toEqual({ ok: false, reason: 'INSUFFICIENT_COINS' });
  });
  it('una recompensa borrada no se canjea', () => {
    expect(canPurchase({ item: { ...custom, isActive: false }, coinBalance: 1000, level: 1, ownedQuantity: 0 })).toEqual({ ok: false, reason: 'INACTIVE' });
  });
});

describe('canCreateCustomReward', () => {
  const ok = { title: 'Una tarde de cine', price: 150, activeCount: 0 };
  it('acepta una recompensa válida y recorta el título', () => {
    expect(canCreateCustomReward({ ...ok, title: '  Una tarde de cine  ' })).toEqual({ ok: true, title: 'Una tarde de cine' });
  });
  it('el título debe tener entre 3 y 80 caracteres (ya recortado)', () => {
    expect(canCreateCustomReward({ ...ok, title: 'ab' })).toEqual({ ok: false, reason: 'TITLE_LENGTH' });
    expect(canCreateCustomReward({ ...ok, title: '  ab  ' })).toEqual({ ok: false, reason: 'TITLE_LENGTH' });
    expect(canCreateCustomReward({ ...ok, title: 'abc' }).ok).toBe(true);
    expect(canCreateCustomReward({ ...ok, title: 'x'.repeat(80) }).ok).toBe(true);
    expect(canCreateCustomReward({ ...ok, title: 'x'.repeat(81) })).toEqual({ ok: false, reason: 'TITLE_LENGTH' });
  });
  it('el precio debe ser entero entre 20 y 5000', () => {
    expect(canCreateCustomReward({ ...ok, price: 19 })).toEqual({ ok: false, reason: 'PRICE_RANGE' });
    expect(canCreateCustomReward({ ...ok, price: 20 }).ok).toBe(true);
    expect(canCreateCustomReward({ ...ok, price: 5000 }).ok).toBe(true);
    expect(canCreateCustomReward({ ...ok, price: 5001 })).toEqual({ ok: false, reason: 'PRICE_RANGE' });
    expect(canCreateCustomReward({ ...ok, price: 99.5 })).toEqual({ ok: false, reason: 'PRICE_RANGE' });
    expect(canCreateCustomReward({ ...ok, price: Number.NaN })).toEqual({ ok: false, reason: 'PRICE_RANGE' });
  });
  it('máximo 15 activas: la 15.ª entra y la 16.ª no', () => {
    expect(canCreateCustomReward({ ...ok, activeCount: 14 }).ok).toBe(true);
    expect(canCreateCustomReward({ ...ok, activeCount: 15 })).toEqual({ ok: false, reason: 'LIMIT_REACHED' });
  });
});
