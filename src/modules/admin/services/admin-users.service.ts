import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ADMIN_MESSAGES } from '../../../common/constants/admin-messages.constant.js';
import { SystemRole } from '../../../common/enums/system-role.enum.js';
import { GamificationCalculatorService } from '../../gamification/services/gamification-calculator.service.js';
import { GamificationSettingsService } from '../../gamification/services/gamification-settings.service.js';
import { AdminUserItem } from '../admin.types.js';

const USER_COLUMNS = `
  id,
  email,
  username,
  first_name AS "firstName",
  paternal_surname AS "paternalSurname",
  system_role AS "systemRole",
  total_xp AS "totalXp",
  current_level AS "currentLevel",
  current_streak AS "currentStreak",
  is_active AS "isActive"
`;

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly calculator: GamificationCalculatorService,
    private readonly settings: GamificationSettingsService,
  ) {}

  async list(search?: string): Promise<AdminUserItem[]> {
    const term = search?.trim() || null;
    const rows = (await this.dataSource.query(
      `
      SELECT ${USER_COLUMNS}
      FROM users
      WHERE $1::text IS NULL
         OR email ILIKE '%' || $1 || '%'
         OR username ILIKE '%' || $1 || '%'
         OR first_name ILIKE '%' || $1 || '%'
         OR paternal_surname ILIKE '%' || $1 || '%'
      ORDER BY username ASC
      LIMIT 100;
      `,
      [term],
    )) as AdminUserItem[];
    return rows.map((row) => this.normalize(row));
  }

  /** Suma o resta XP a un usuario (el XP nunca baja de 0), recalcula su nivel y deja registro. */
  async adjustXp(
    adminId: string,
    userId: string,
    delta: number,
    reason: string,
  ): Promise<AdminUserItem> {
    const settings = await this.settings.get();

    return this.dataSource.transaction(async (manager) => {
      const locked = (await manager.query(
        `SELECT total_xp FROM users WHERE id = $1 FOR UPDATE;`,
        [userId],
      )) as { total_xp: number }[];
      if (locked.length === 0) {
        throw new NotFoundException(ADMIN_MESSAGES.USER_NOT_FOUND);
      }

      const current = Number(locked[0].total_xp);
      const next = Math.max(0, current + delta);
      const applied = next - current;
      if (applied === 0) {
        throw new BadRequestException(ADMIN_MESSAGES.NO_XP_TO_REMOVE);
      }

      await manager.query(`UPDATE users SET total_xp = $2, current_level = $3 WHERE id = $1;`, [
        userId,
        next,
        this.calculator.calculateLevel(next, settings),
      ]);
      await manager.query(
        `INSERT INTO xp_adjustments (user_id, admin_id, delta, reason) VALUES ($1, $2, $3, $4);`,
        [userId, adminId, applied, reason],
      );

      const rows = (await manager.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1;`, [
        userId,
      ])) as AdminUserItem[];
      return this.normalize(rows[0]);
    });
  }

  async updateRole(adminId: string, userId: string, role: SystemRole): Promise<AdminUserItem> {
    if (adminId === userId) {
      throw new ForbiddenException(ADMIN_MESSAGES.CANNOT_CHANGE_OWN_ROLE);
    }

    // Nota: con TypeORM, `UPDATE ... RETURNING` vía query() devuelve [filas, cantidad] y no solo
    // las filas, por eso se comprueba antes y se vuelve a leer después.
    const existing = (await this.dataSource.query(`SELECT id FROM users WHERE id = $1;`, [
      userId,
    ])) as { id: string }[];
    if (existing.length === 0) {
      throw new NotFoundException(ADMIN_MESSAGES.USER_NOT_FOUND);
    }

    await this.dataSource.query(`UPDATE users SET system_role = $2 WHERE id = $1;`, [userId, role]);

    const rows = (await this.dataSource.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1;`, [
      userId,
    ])) as AdminUserItem[];
    return this.normalize(rows[0]);
  }

  private normalize(row: AdminUserItem): AdminUserItem {
    return {
      ...row,
      totalXp: Number(row.totalXp),
      currentLevel: Number(row.currentLevel),
      currentStreak: Number(row.currentStreak),
    };
  }
}
