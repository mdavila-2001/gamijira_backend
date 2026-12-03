import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AvatarConfig, AvatarLoadout, DEFAULT_AVATAR_CONFIG, isValidAvatarConfig, mergeAvatarConfig, resolveAvatarLoadout } from './avatar.rules.js';
import { UpdateAvatarDto } from './dto/update-avatar.dto.js';

export interface AvatarView {
  avatarConfig: AvatarConfig;
  avatarLoadout: AvatarLoadout;
}

@Injectable()
export class AvatarService {
  constructor(private readonly dataSource: DataSource) {}

  /** Configuración base y accesorios equipados, con dos columnas explícitas y una unión (sin `SELECT *`). */
  async get(userId: string): Promise<AvatarView> {
    const config = await this.readConfig(userId);
    const equipped = (await this.dataSource.query(
      `SELECT s.category, s.effect_key AS "effectKey"
       FROM user_inventory i JOIN shop_items s ON s.id = i.item_id
       WHERE i.user_id = $1 AND i.is_equipped AND i.quantity > 0 AND s.category IN ('HEADGEAR', 'EYEWEAR', 'FRAME')
       ORDER BY s.category;`,
      [userId],
    )) as { category: string; effectKey: string }[];
    return { avatarConfig: config, avatarLoadout: resolveAvatarLoadout(config, equipped) };
  }

  /** Cambia solo las preferencias base: `jsonb ||` fusiona en una sentencia, sin leer y reescribir toda la fila. */
  async update(userId: string, dto: UpdateAvatarDto): Promise<AvatarView> {
    const current = await this.readConfig(userId);
    const next = mergeAvatarConfig(current, dto as Record<string, unknown>);
    await this.dataSource.query(`UPDATE users SET avatar_config = $2::jsonb WHERE id = $1;`, [userId, JSON.stringify(next)]);
    return this.get(userId);
  }

  private async readConfig(userId: string): Promise<AvatarConfig> {
    const rows = (await this.dataSource.query(`SELECT avatar_config AS "avatarConfig" FROM users WHERE id = $1;`, [userId])) as {
      avatarConfig: unknown;
    }[];
    if (!rows[0]) throw new NotFoundException('Usuario no encontrado.');
    // Una configuración guardada antes de existir una clave cae a los valores por defecto, nunca rompe el dibujo.
    return isValidAvatarConfig(rows[0].avatarConfig) ? rows[0].avatarConfig : { ...DEFAULT_AVATAR_CONFIG, ...(rows[0].avatarConfig as object) } as AvatarConfig;
  }
}
