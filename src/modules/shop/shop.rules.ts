import { ShopCategory, ShopScope } from './entities/shop-item.entity.js';

export interface PurchasableItem {
  category: ShopCategory;
  price: number;
  minLevel: number;
  maxStock: number;
  isActive: boolean;
  scope?: ShopScope;
}

export type PurchaseDenial = 'INACTIVE' | 'LEVEL_TOO_LOW' | 'INSUFFICIENT_COINS' | 'ALREADY_OWNED' | 'STOCK_FULL';

export type PurchaseDecision = { ok: true } | { ok: false; reason: PurchaseDenial };

export interface PurchaseInput {
  item: PurchasableItem;
  coinBalance: number;
  level: number;
  ownedQuantity: number;
}

/**
 * Regla pura de compra. El orden importa: primero lo que el jugador no puede cambiar
 * (artículo retirado, nivel) y al final el saldo, para que el mensaje sea el más útil.
 */
export const canPurchase = ({ item, coinBalance, level, ownedQuantity }: PurchaseInput): PurchaseDecision => {
  if (!item.isActive) return { ok: false, reason: 'INACTIVE' };
  // Una recompensa propia se puede canjear cuantas veces se quiera: solo importa el saldo.
  if (item.scope === ShopScope.USER_CUSTOM) {
    return coinBalance < item.price ? { ok: false, reason: 'INSUFFICIENT_COINS' } : { ok: true };
  }
  if (level < item.minLevel) return { ok: false, reason: 'LEVEL_TOO_LOW' };
  if (item.category !== ShopCategory.CONSUMABLE && ownedQuantity > 0) return { ok: false, reason: 'ALREADY_OWNED' };
  if (ownedQuantity >= item.maxStock) return { ok: false, reason: 'STOCK_FULL' };
  if (coinBalance < item.price) return { ok: false, reason: 'INSUFFICIENT_COINS' };
  return { ok: true };
};

export const PURCHASE_DENIAL_MESSAGES: Readonly<Record<PurchaseDenial, string>> = {
  INACTIVE: 'Este artículo ya no está disponible.',
  LEVEL_TOO_LOW: 'Aún no tienes el nivel necesario para este artículo.',
  INSUFFICIENT_COINS: 'No tienes monedas suficientes para esta compra.',
  ALREADY_OWNED: 'Ya tienes este artículo.',
  STOCK_FULL: 'Ya tienes el máximo de unidades de este artículo.',
};

/** Solo los cosméticos se equipan; los consumibles se gastan solos. */
export const isEquippable = (category: ShopCategory): boolean =>
  category === ShopCategory.PALETTE ||
  category === ShopCategory.TITLE ||
  category === ShopCategory.HEADGEAR ||
  category === ShopCategory.EYEWEAR ||
  category === ShopCategory.FRAME;

export const CUSTOM_TITLE_MIN = 3;
export const CUSTOM_TITLE_MAX = 80;
export const CUSTOM_PRICE_MIN = 20;
export const CUSTOM_PRICE_MAX = 5000;
export const CUSTOM_ACTIVE_LIMIT = 15;

export type CustomRewardDenial = 'TITLE_LENGTH' | 'PRICE_RANGE' | 'LIMIT_REACHED';

export type CustomRewardDecision = { ok: true; title: string } | { ok: false; reason: CustomRewardDenial };

export const CUSTOM_REWARD_MESSAGES: Readonly<Record<CustomRewardDenial, string>> = {
  TITLE_LENGTH: `El nombre debe tener entre ${CUSTOM_TITLE_MIN} y ${CUSTOM_TITLE_MAX} caracteres.`,
  PRICE_RANGE: `El precio debe ser un número entero entre ${CUSTOM_PRICE_MIN} y ${CUSTOM_PRICE_MAX} monedas.`,
  LIMIT_REACHED: `Ya tienes ${CUSTOM_ACTIVE_LIMIT} recompensas activas. Elimina una para crear otra.`,
};

/** Valida una recompensa propia antes de guardarla. Devuelve el título ya recortado. */
export const canCreateCustomReward = ({
  title,
  price,
  activeCount,
}: {
  title: string;
  price: number;
  activeCount: number;
}): CustomRewardDecision => {
  const clean = title.trim();
  if (clean.length < CUSTOM_TITLE_MIN || clean.length > CUSTOM_TITLE_MAX) return { ok: false, reason: 'TITLE_LENGTH' };
  if (!Number.isInteger(price) || price < CUSTOM_PRICE_MIN || price > CUSTOM_PRICE_MAX) return { ok: false, reason: 'PRICE_RANGE' };
  if (activeCount >= CUSTOM_ACTIVE_LIMIT) return { ok: false, reason: 'LIMIT_REACHED' };
  return { ok: true, title: clean };
};
