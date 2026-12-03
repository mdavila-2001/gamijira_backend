/** Claves permitidas del avatar base. Cerradas a propósito: el cliente nunca manda colores ni formas libres. */
export const SKIN_TONES = ['s1', 's2', 's3', 's4'] as const;
export const HAIR_STYLES = ['h0', 'h1', 'h2', 'h3'] as const; // h0 = sin cabello
export const HAIR_COLORS = ['c1', 'c2', 'c3', 'c4'] as const;
export const ACCENT_KEYS = ['crimson', 'arcane', 'cyber', 'success', 'gold'] as const;

export interface AvatarConfig {
  skinTone: (typeof SKIN_TONES)[number];
  hairStyle: (typeof HAIR_STYLES)[number];
  hairColor: (typeof HAIR_COLORS)[number];
  accentKey: (typeof ACCENT_KEYS)[number];
}

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = { skinTone: 's2', hairStyle: 'h1', hairColor: 'c1', accentKey: 'crimson' };

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === 'string' && (list as readonly string[]).includes(value);

/** Un objeto cualquiera es una configuración válida solo si sus cuatro claves están en las listas cerradas. */
export const isValidAvatarConfig = (value: unknown): value is AvatarConfig => {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return isOneOf(SKIN_TONES, v['skinTone']) && isOneOf(HAIR_STYLES, v['hairStyle']) && isOneOf(HAIR_COLORS, v['hairColor']) && isOneOf(ACCENT_KEYS, v['accentKey']);
};

/** Mezcla un cambio parcial sobre la configuración actual, ignorando cualquier clave que no esté permitida. */
export const mergeAvatarConfig = (current: AvatarConfig, patch: Partial<Record<keyof AvatarConfig, unknown>>): AvatarConfig => ({
  skinTone: isOneOf(SKIN_TONES, patch.skinTone) ? patch.skinTone : current.skinTone,
  hairStyle: isOneOf(HAIR_STYLES, patch.hairStyle) ? patch.hairStyle : current.hairStyle,
  hairColor: isOneOf(HAIR_COLORS, patch.hairColor) ? patch.hairColor : current.hairColor,
  accentKey: isOneOf(ACCENT_KEYS, patch.accentKey) ? patch.accentKey : current.accentKey,
});

export type AccessoryCategory = 'HEADGEAR' | 'EYEWEAR' | 'FRAME';

export interface EquippedItem {
  category: string;
  effectKey: string;
}

export interface AvatarLoadout extends AvatarConfig {
  headgear: string | null;
  eyewear: string | null;
  frame: string | null;
}

const ACCESSORY_SLOT: Readonly<Record<AccessoryCategory, 'headgear' | 'eyewear' | 'frame'>> = {
  HEADGEAR: 'headgear',
  EYEWEAR: 'eyewear',
  FRAME: 'frame',
};

/**
 * Lo que se dibuja: la configuración base más los accesorios **equipados** (que solo pueden venir del
 * inventario). Una categoría que no es de accesorio se ignora y, si hay dos del mismo tipo, gana el primero.
 * Función pura: nunca inventa un accesorio que no esté en `equippedItems`.
 */
export const resolveAvatarLoadout = (config: AvatarConfig, equippedItems: readonly EquippedItem[]): AvatarLoadout => {
  const slots: Record<'headgear' | 'eyewear' | 'frame', string | null> = { headgear: null, eyewear: null, frame: null };
  for (const item of equippedItems) {
    const slot = ACCESSORY_SLOT[item.category as AccessoryCategory];
    if (slot && slots[slot] === null) slots[slot] = item.effectKey;
  }
  return { ...config, ...slots };
};

/** Una configuración guardada antes de existir una clave cae a los valores por defecto: nunca rompe el dibujo. */
export const normalizeAvatarConfig = (raw: unknown): AvatarConfig =>
  isValidAvatarConfig(raw) ? raw : ({ ...DEFAULT_AVATAR_CONFIG, ...((raw ?? {}) as object) } as AvatarConfig);

/** Lo que devuelve la fila de `AVATAR_LATERAL_SQL`, resuelto a lo que se dibuja. */
export const loadoutFromRow = (avatarConfig: unknown, equipped: readonly EquippedItem[] | null): AvatarLoadout =>
  resolveAvatarLoadout(normalizeAvatarConfig(avatarConfig), equipped ?? []);
