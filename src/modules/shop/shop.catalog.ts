import { ShopCategory } from './entities/shop-item.entity.js';

export interface CatalogEntry {
  code: string;
  name: string;
  description: string;
  category: ShopCategory;
  price: number;
  minLevel: number;
  maxStock: number;
  effectKey: string;
}

export const STREAK_FREEZE_CODE = 'STREAK_FREEZE';
export const REST_DAY_CODE = 'REST_DAY';

/** Catálogo del sistema. Se sincroniza por `code` al iniciar: cambiar un precio aquí lo actualiza. */
export const SHOP_CATALOG: readonly CatalogEntry[] = [
  { code: STREAK_FREEZE_CODE, name: 'Congelador de racha', description: 'Protege tu racha si fallas un día. Se usa solo al volver.', category: ShopCategory.CONSUMABLE, price: 80, minLevel: 1, maxStock: 3, effectKey: 'streak_freeze' },
  { code: REST_DAY_CODE, name: 'Día de descanso', description: 'Un pase para descansar un día sin perder la racha.', category: ShopCategory.CONSUMABLE, price: 150, minLevel: 2, maxStock: 2, effectKey: 'rest_day' },
  { code: 'PALETTE_ARCANE', name: 'Paleta arcana', description: 'Cambia el color de acento a púrpura.', category: ShopCategory.PALETTE, price: 200, minLevel: 2, maxStock: 1, effectKey: 'arcane' },
  { code: 'PALETTE_CYBER', name: 'Paleta cian', description: 'Cambia el color de acento a cian eléctrico.', category: ShopCategory.PALETTE, price: 200, minLevel: 2, maxStock: 1, effectKey: 'cyber' },
  { code: 'PALETTE_GOLD', name: 'Paleta ámbar', description: 'Cambia el color de acento a ámbar.', category: ShopCategory.PALETTE, price: 200, minLevel: 3, maxStock: 1, effectKey: 'gold' },
  { code: 'PALETTE_EMERALD', name: 'Paleta esmeralda', description: 'Cambia el color de acento a verde.', category: ShopCategory.PALETTE, price: 200, minLevel: 3, maxStock: 1, effectKey: 'emerald' },
  { code: 'HAT_WIZARD', name: 'Sombrero arcano', description: 'Un sombrero puntiagudo para tu avatar.', category: ShopCategory.HEADGEAR, price: 180, minLevel: 2, maxStock: 1, effectKey: 'wizard' },
  { code: 'HAT_CROWN', name: 'Corona', description: 'Una corona dorada para tu avatar.', category: ShopCategory.HEADGEAR, price: 260, minLevel: 3, maxStock: 1, effectKey: 'crown' },
  { code: 'VISOR_TACTICAL', name: 'Visor táctico', description: 'Un visor cian para tu avatar.', category: ShopCategory.EYEWEAR, price: 150, minLevel: 1, maxStock: 1, effectKey: 'tactical' },
  { code: 'VISOR_AMBER', name: 'Visor ámbar', description: 'Un visor ámbar para tu avatar.', category: ShopCategory.EYEWEAR, price: 200, minLevel: 2, maxStock: 1, effectKey: 'amber' },
  { code: 'FRAME_CRIMSON', name: 'Marco carmesí', description: 'Un marco carmesí alrededor de tu avatar.', category: ShopCategory.FRAME, price: 120, minLevel: 1, maxStock: 1, effectKey: 'crimson' },
  { code: 'FRAME_GOLD', name: 'Marco dorado', description: 'Un marco dorado alrededor de tu avatar.', category: ShopCategory.FRAME, price: 240, minLevel: 3, maxStock: 1, effectKey: 'gold' },
  { code: 'TITLE_CHRONICLER', name: 'Cronista del equipo', description: 'Título que se muestra bajo tu nombre.', category: ShopCategory.TITLE, price: 100, minLevel: 1, maxStock: 1, effectKey: 'title' },
  { code: 'TITLE_BOSS_HUNTER', name: 'Cazador de Bosses', description: 'Título que se muestra bajo tu nombre.', category: ShopCategory.TITLE, price: 120, minLevel: 2, maxStock: 1, effectKey: 'title' },
  { code: 'TITLE_IRON_STREAK', name: 'Racha de hierro', description: 'Título que se muestra bajo tu nombre.', category: ShopCategory.TITLE, price: 150, minLevel: 3, maxStock: 1, effectKey: 'title' },
];
