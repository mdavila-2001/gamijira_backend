import { IsIn, IsOptional } from 'class-validator';
import { ACCENT_KEYS, HAIR_COLORS, HAIR_STYLES, SKIN_TONES } from '../avatar.rules.js';

/** Solo claves de listas cerradas: un color o estilo fuera del catálogo da 400. */
export class UpdateAvatarDto {
  @IsOptional()
  @IsIn(SKIN_TONES)
  skinTone?: (typeof SKIN_TONES)[number];

  @IsOptional()
  @IsIn(HAIR_STYLES)
  hairStyle?: (typeof HAIR_STYLES)[number];

  @IsOptional()
  @IsIn(HAIR_COLORS)
  hairColor?: (typeof HAIR_COLORS)[number];

  @IsOptional()
  @IsIn(ACCENT_KEYS)
  accentKey?: (typeof ACCENT_KEYS)[number];
}
