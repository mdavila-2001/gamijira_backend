import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SystemRole } from '../../common/enums/system-role.enum.js';

export interface CreateUserData {
  email: string;
  username: string;
  password: string;
  firstName: string;
  middleName?: string | null;
  paternalSurname: string;
  maternalSurname?: string | null;
}

export interface UserDbRecord {
  id: string;
  email: string;
  username: string;
  first_name: string;
  middle_name: string | null;
  paternal_surname: string;
  maternal_surname: string | null;
  system_role: SystemRole;
  total_xp: number;
  current_level: number;
  created_at: Date;
}

export interface AuthenticatedUserDbRecord {
  id: string;
  email: string;
  username: string;
  first_name: string;
  middle_name: string | null;
  paternal_surname: string;
  maternal_surname: string | null;
  system_role: SystemRole;
  total_xp: number;
  current_level: number;
  current_streak: number;
  coin_balance: number;
  is_active: boolean;
}

export interface UserSearchDbRecord {
  id: string;
  email: string;
  username: string;
  first_name: string;
  paternal_surname: string;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly dataSource: DataSource) {}

  async createUserWithPgcrypto(data: CreateUserData): Promise<UserDbRecord> {
    const query = `
      INSERT INTO users (
        email, username, password_hash, first_name, middle_name, paternal_surname, maternal_surname
      ) VALUES (
        $1, $2, crypt($3, gen_salt('bf', 10)), $4, $5, $6, $7
      ) RETURNING id, email, username, first_name, middle_name, paternal_surname, maternal_surname, system_role, total_xp, current_level, created_at;
    `;

    const parameters: (string | null)[] = [
      data.email,
      data.username,
      data.password,
      data.firstName,
      data.middleName ?? null,
      data.paternalSurname,
      data.maternalSurname ?? null,
    ];

    const result = (await this.dataSource.query(query, parameters)) as UserDbRecord[];
    return result[0];
  }

  async validateUserCredentials(
    email: string,
    password: string,
  ): Promise<AuthenticatedUserDbRecord | null> {
    const query = `
      SELECT id, email, username, first_name, middle_name, paternal_surname, maternal_surname,
             system_role, total_xp, current_level, current_streak, coin_balance, is_active
      FROM users
      WHERE email = $1
        AND password_hash = crypt($2, password_hash)
        AND is_active = TRUE;
    `;

    const result = (await this.dataSource.query(query, [email, password])) as AuthenticatedUserDbRecord[];
    return result[0] ?? null;
  }

  async findById(id: string): Promise<AuthenticatedUserDbRecord | null> {
    const query = `
      SELECT id, email, username, first_name, middle_name, paternal_surname, maternal_surname,
             system_role, total_xp, current_level, current_streak, coin_balance, is_active
      FROM users
      WHERE id = $1 AND is_active = TRUE;
    `;

    const result = (await this.dataSource.query(query, [id])) as AuthenticatedUserDbRecord[];
    return result[0] ?? null;
  }

  async searchUsers(search?: string): Promise<UserSearchDbRecord[]> {
    const normalized = search?.trim() || null;
    const query = `
      SELECT id, email, username, first_name, paternal_surname
      FROM users
      WHERE is_active = TRUE
        AND (
          $1::text IS NULL
          OR email ILIKE '%' || $1 || '%'
          OR username ILIKE '%' || $1 || '%'
          OR first_name ILIKE '%' || $1 || '%'
          OR paternal_surname ILIKE '%' || $1 || '%'
        )
      ORDER BY username ASC
      LIMIT 20;
    `;

    return (await this.dataSource.query(query, [
      normalized,
    ])) as UserSearchDbRecord[];
  }
}

