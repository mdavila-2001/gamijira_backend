import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR_CONFIG, isValidAvatarConfig, mergeAvatarConfig, resolveAvatarLoadout } from './avatar.rules.js';
import { UpdateAvatarDto } from './dto/update-avatar.dto.js';

describe('isValidAvatarConfig', () => {
  it('acepta la configuración por defecto y rechaza claves fuera de las listas cerradas', () => {
    expect(isValidAvatarConfig(DEFAULT_AVATAR_CONFIG)).toBe(true);
    expect(isValidAvatarConfig({ ...DEFAULT_AVATAR_CONFIG, hairColor: '#ff0000' })).toBe(false);
    expect(isValidAvatarConfig({ ...DEFAULT_AVATAR_CONFIG, hairStyle: 'h9' })).toBe(false);
    expect(isValidAvatarConfig({ skinTone: 's1' })).toBe(false);
    expect(isValidAvatarConfig(null)).toBe(false);
    expect(isValidAvatarConfig('s1')).toBe(false);
  });
});

describe('mergeAvatarConfig', () => {
  it('cambia solo lo permitido e ignora lo demás', () => {
    expect(mergeAvatarConfig(DEFAULT_AVATAR_CONFIG, { hairColor: 'c3', accentKey: 'arcane' })).toEqual({ ...DEFAULT_AVATAR_CONFIG, hairColor: 'c3', accentKey: 'arcane' });
    expect(mergeAvatarConfig(DEFAULT_AVATAR_CONFIG, { skinTone: 'rojo-fuego', hairStyle: 42 })).toEqual(DEFAULT_AVATAR_CONFIG);
    expect(mergeAvatarConfig(DEFAULT_AVATAR_CONFIG, {})).toEqual(DEFAULT_AVATAR_CONFIG);
  });
});

describe('resolveAvatarLoadout', () => {
  it('sin accesorios equipados no hay accesorios', () => {
    expect(resolveAvatarLoadout(DEFAULT_AVATAR_CONFIG, [])).toEqual({ ...DEFAULT_AVATAR_CONFIG, headgear: null, eyewear: null, frame: null });
  });
  it('coloca cada accesorio equipado en su ranura', () => {
    const loadout = resolveAvatarLoadout(DEFAULT_AVATAR_CONFIG, [
      { category: 'HEADGEAR', effectKey: 'wizard' },
      { category: 'EYEWEAR', effectKey: 'tactical' },
      { category: 'FRAME', effectKey: 'gold' },
    ]);
    expect(loadout).toMatchObject({ headgear: 'wizard', eyewear: 'tactical', frame: 'gold' });
  });
  it('ignora lo que no es accesorio (paletas, títulos, consumibles): nunca aparece en el dibujo', () => {
    const loadout = resolveAvatarLoadout(DEFAULT_AVATAR_CONFIG, [
      { category: 'PALETTE', effectKey: 'arcane' },
      { category: 'TITLE', effectKey: 'title' },
      { category: 'CONSUMABLE', effectKey: 'streak_freeze' },
    ]);
    expect(loadout).toEqual({ ...DEFAULT_AVATAR_CONFIG, headgear: null, eyewear: null, frame: null });
  });
  it('si llegan dos de una misma ranura gana el primero', () => {
    expect(resolveAvatarLoadout(DEFAULT_AVATAR_CONFIG, [{ category: 'HEADGEAR', effectKey: 'crown' }, { category: 'HEADGEAR', effectKey: 'wizard' }]).headgear).toBe('crown');
  });
  it('conserva la configuración base intacta', () => {
    const base = { skinTone: 's4', hairStyle: 'h3', hairColor: 'c2', accentKey: 'cyber' } as const;
    expect(resolveAvatarLoadout(base, [{ category: 'FRAME', effectKey: 'crimson' }])).toMatchObject(base);
  });
});

describe('UpdateAvatarDto (validación de entrada)', () => {
  const errorsOf = async (payload: object) => (await validate(plainToInstance(UpdateAvatarDto, payload))).map((e) => e.property);
  it('acepta cambios parciales con claves del catálogo', async () => {
    expect(await errorsOf({})).toEqual([]);
    expect(await errorsOf({ hairColor: 'c4' })).toEqual([]);
    expect(await errorsOf({ skinTone: 's1', hairStyle: 'h0', hairColor: 'c1', accentKey: 'gold' })).toEqual([]);
  });
  it('rechaza estilos y colores fuera del catálogo (400 en la API)', async () => {
    expect(await errorsOf({ hairColor: '#ff00ff' })).toEqual(['hairColor']);
    expect(await errorsOf({ hairStyle: 'mohawk' })).toEqual(['hairStyle']);
    expect(await errorsOf({ skinTone: 's9', accentKey: 'rosa' })).toEqual(['skinTone', 'accentKey']);
  });
});
