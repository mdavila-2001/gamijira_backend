import type { AvatarConfig } from '../../avatar/avatar.rules.js';
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SystemRole } from '../../../common/enums/system-role.enum.js';

@Check('chk_users_coin_balance_nonneg', '"coin_balance" >= 0')
@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true, nullable: false })
  email: string;

  @Column({ type: 'varchar', length: 50, unique: true, nullable: false })
  username: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255, nullable: false, select: false })
  passwordHash: string;

  @Column({ name: 'first_name', type: 'varchar', length: 100, nullable: false })
  firstName: string;

  @Column({ name: 'middle_name', type: 'varchar', length: 100, nullable: true })
  middleName: string | null;

  @Column({ name: 'paternal_surname', type: 'varchar', length: 100, nullable: false })
  paternalSurname: string;

  @Column({ name: 'maternal_surname', type: 'varchar', length: 100, nullable: true })
  maternalSurname: string | null;

  @Column({
    name: 'system_role',
    type: 'enum',
    enum: SystemRole,
    default: SystemRole.USER,
  })
  systemRole: SystemRole;

  @Column({ name: 'total_xp', type: 'int', default: 0 })
  totalXp: number;

  @Column({ name: 'current_level', type: 'int', default: 1 })
  currentLevel: number;

  /** Saldo de monedas; es la suma de `coin_transactions` y nunca baja de 0. */
  @Column({ name: 'coin_balance', type: 'int', default: 0 })
  coinBalance: number;

  /** Preferencias base del avatar (cuatro claves de listas cerradas). Los accesorios salen del inventario equipado. */
  @Column({
    name: 'avatar_config',
    type: 'jsonb',
    default: () => `'{"skinTone":"s2","hairStyle":"h1","hairColor":"c1","accentKey":"crimson"}'::jsonb`,
  })
  avatarConfig: AvatarConfig;

  /** Último día de descanso programado: ese día no rompe la racha. Se consume 1 pase al programarlo. */
  @Column({ name: 'rest_day_on', type: 'date', nullable: true })
  restDayOn: string | null;

  @Column({ name: 'current_streak', type: 'int', default: 0 })
  currentStreak: number;

  @Column({ name: 'last_completed_date', type: 'date', nullable: true })
  lastCompletedDate: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

