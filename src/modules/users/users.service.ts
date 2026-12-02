import { ConflictException, Injectable } from '@nestjs/common';
import { AUTH_MESSAGES } from '../../common/constants/auth-messages.constant.js';
import { SystemRole } from '../../common/enums/system-role.enum.js';
import {
  AuthenticatedUserDbRecord,
  CreateUserData,
  UserDbRecord,
  UserSearchDbRecord,
  UsersRepository,
} from './users.repository.js';

export const MIN_SEARCH_LENGTH = 2;

export interface UserSummaryResponse {
  id: string;
  email: string;
  username: string;
  firstName: string;
  paternalSurname: string;
}

export interface CreatedUserResponse {
  id: string;
  email: string;
  username: string;
  firstName: string;
  middleName: string | null;
  paternalSurname: string;
  maternalSurname: string | null;
  systemRole: SystemRole;
  totalXp: number;
  currentLevel: number;
  createdAt: Date;
}

export interface AuthenticatedUserResponse {
  id: string;
  email: string;
  username: string;
  firstName: string;
  middleName: string | null;
  paternalSurname: string;
  maternalSurname: string | null;
  systemRole: SystemRole;
  totalXp: number;
  currentLevel: number;
  currentStreak: number;
  coinBalance: number;
  isActive: boolean;
}

interface PostgresError {
  code?: string;
  message?: string;
}

function isPostgresError(error: unknown): error is PostgresError {
  return typeof error === 'object' && error !== null && 'code' in error;
}

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async create(data: CreateUserData): Promise<CreatedUserResponse> {
    try {
      const record: UserDbRecord = await this.usersRepository.createUserWithPgcrypto(data);
      return this.mapToCreatedUserResponse(record);
    } catch (error: unknown) {
      if (isPostgresError(error) && error.code === '23505') {
        throw new ConflictException(AUTH_MESSAGES.EMAIL_OR_USERNAME_EXISTS);
      }
      throw error;
    }
  }

  async validateCredentials(
    email: string,
    password: string,
  ): Promise<AuthenticatedUserResponse | null> {
    const record: AuthenticatedUserDbRecord | null =
      await this.usersRepository.validateUserCredentials(email, password);

    if (!record) {
      return null;
    }

    return this.mapToAuthenticatedUserResponse(record);
  }

  async findById(id: string): Promise<AuthenticatedUserResponse | null> {
    const record: AuthenticatedUserDbRecord | null = await this.usersRepository.findById(id);
    if (!record) {
      return null;
    }
    return this.mapToAuthenticatedUserResponse(record);
  }

  async searchUsers(search?: string): Promise<UserSummaryResponse[]> {
    if ((search?.trim().length ?? 0) < MIN_SEARCH_LENGTH) {
      return [];
    }
    const records: UserSearchDbRecord[] =
      await this.usersRepository.searchUsers(search);
    return records.map((r) => ({
      id: r.id,
      email: r.email,
      username: r.username,
      firstName: r.first_name,
      paternalSurname: r.paternal_surname,
    }));
  }

  private mapToCreatedUserResponse(record: UserDbRecord): CreatedUserResponse {
    return {
      id: record.id,
      email: record.email,
      username: record.username,
      firstName: record.first_name,
      middleName: record.middle_name,
      paternalSurname: record.paternal_surname,
      maternalSurname: record.maternal_surname,
      systemRole: record.system_role,
      totalXp: Number(record.total_xp),
      currentLevel: Number(record.current_level),
      createdAt: record.created_at,
    };
  }

  private mapToAuthenticatedUserResponse(
    record: AuthenticatedUserDbRecord,
  ): AuthenticatedUserResponse {
    return {
      id: record.id,
      email: record.email,
      username: record.username,
      firstName: record.first_name,
      middleName: record.middle_name ?? null,
      paternalSurname: record.paternal_surname,
      maternalSurname: record.maternal_surname ?? null,
      systemRole: record.system_role,
      totalXp: Number(record.total_xp),
      currentLevel: Number(record.current_level),
      currentStreak: Number(record.current_streak ?? 0),
      coinBalance: Number(record.coin_balance ?? 0),
      isActive: Boolean(record.is_active),
    };
  }
}

