import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { SystemRole } from '../../common/enums/system-role.enum.js';
import {
  AuthenticatedUserDbRecord,
  CreateUserData,
  UserDbRecord,
  UsersRepository,
} from './users.repository.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let usersService: UsersService;
  let usersRepository: {
    createUserWithPgcrypto: ReturnType<typeof vi.fn>;
    validateUserCredentials: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    searchUsers: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    usersRepository = {
      createUserWithPgcrypto: vi.fn(),
      validateUserCredentials: vi.fn(),
      findById: vi.fn(),
      searchUsers: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: UsersRepository,
          useValue: usersRepository,
        },
      ],
    }).compile();

    usersService = module.get<UsersService>(UsersService);
  });

  describe('create', () => {
    it('should successfully register a user with 4 name fields and omit password_hash', async () => {
      // Given: Un RegisterDto válido con 4 campos de nombre
      const createData: CreateUserData = {
        email: 'danny@test.com',
        username: 'dannydav',
        password: 'SecurePassword123!',
        firstName: 'Danny',
        middleName: 'Marcelo',
        paternalSurname: 'Dávila',
        maternalSurname: 'Barrancos',
      };

      const mockDbRecord: UserDbRecord = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'danny@test.com',
        username: 'dannydav',
        first_name: 'Danny',
        middle_name: 'Marcelo',
        paternal_surname: 'Dávila',
        maternal_surname: 'Barrancos',
        system_role: SystemRole.USER,
        total_xp: 0,
        current_level: 1,
        created_at: new Date('2026-11-01T20:00:00Z'),
      };

      usersRepository.createUserWithPgcrypto.mockResolvedValue(mockDbRecord);

      // When: Se invoca usersService.create(createData)
      const result = await usersService.create(createData);

      // Then: El repositorio ejecuta la inserción y retorna el usuario registrado sin password_hash
      expect(usersRepository.createUserWithPgcrypto).toHaveBeenCalledWith(createData);
      expect(result).toEqual({
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'danny@test.com',
        username: 'dannydav',
        firstName: 'Danny',
        middleName: 'Marcelo',
        paternalSurname: 'Dávila',
        maternalSurname: 'Barrancos',
        systemRole: SystemRole.USER,
        totalXp: 0,
        currentLevel: 1,
        createdAt: mockDbRecord.created_at,
      });
      expect(result).not.toHaveProperty('password_hash');
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('should throw ConflictException when PostgreSQL throws unique violation (23505)', async () => {
      // Given: Un DTO con un email o username que ya existe
      const createData: CreateUserData = {
        email: 'duplicate@test.com',
        username: 'duplicate_user',
        password: 'Password123!',
        firstName: 'John',
        paternalSurname: 'Doe',
      };

      const postgresDuplicateError = {
        name: 'QueryFailedError',
        code: '23505',
        detail: 'Key (email)=(duplicate@test.com) already exists.',
      };

      usersRepository.createUserWithPgcrypto.mockRejectedValue(postgresDuplicateError);

      // When & Then: El servicio intercepta el error 23505 y lanza ConflictException
      await expect(usersService.create(createData)).rejects.toThrow(
        new ConflictException('Email or username already exists'),
      );
    });

    it('should rethrow generic unexpected errors', async () => {
      const createData: CreateUserData = {
        email: 'error@test.com',
        username: 'error_user',
        password: 'Password123!',
        firstName: 'John',
        paternalSurname: 'Doe',
      };

      const genericError = new Error('Database connection failed');
      usersRepository.createUserWithPgcrypto.mockRejectedValue(genericError);

      await expect(usersService.create(createData)).rejects.toThrow('Database connection failed');
    });
  });

  describe('validateCredentials', () => {
    it('should return authenticated user when credentials match in database', async () => {
      const mockRecord: AuthenticatedUserDbRecord = {
        id: 'user-uuid-1',
        email: 'user@test.com',
        username: 'user_dev',
        first_name: 'Ana',
        middle_name: null,
        paternal_surname: 'Lopez',
        maternal_surname: null,
        system_role: SystemRole.USER,
        total_xp: 50,
        current_level: 2,
        current_streak: 3,
        is_active: true,
      };

      usersRepository.validateUserCredentials.mockResolvedValue(mockRecord);

      const result = await usersService.validateCredentials('user@test.com', 'ValidPassword123!');

      expect(usersRepository.validateUserCredentials).toHaveBeenCalledWith(
        'user@test.com',
        'ValidPassword123!',
      );
      expect(result).toEqual({
        id: 'user-uuid-1',
        email: 'user@test.com',
        username: 'user_dev',
        firstName: 'Ana',
        middleName: null,
        paternalSurname: 'Lopez',
        maternalSurname: null,
        systemRole: SystemRole.USER,
        totalXp: 50,
        currentLevel: 2,
        currentStreak: 3,
        isActive: true,
      });
    });

    it('should return null when credentials do not match or user does not exist', async () => {
      usersRepository.validateUserCredentials.mockResolvedValue(null);

      const result = await usersService.validateCredentials('user@test.com', 'WrongPassword!');

      expect(result).toBeNull();
    });
  });
  describe('searchUsers', () => {
    it('should return an empty list without querying when the term is shorter than 2 characters', async () => {
      expect(await usersService.searchUsers(undefined)).toEqual([]);
      expect(await usersService.searchUsers('  a ')).toEqual([]);
      expect(usersRepository.searchUsers).not.toHaveBeenCalled();
    });

    it('should map repository rows when the term is long enough', async () => {
      usersRepository.searchUsers.mockResolvedValue([
        {
          id: 'u-1',
          email: 'ana@test.com',
          username: 'ana',
          first_name: 'Ana',
          paternal_surname: 'Lopez',
        },
      ]);

      const result = await usersService.searchUsers('an');

      expect(usersRepository.searchUsers).toHaveBeenCalledWith('an');
      expect(result).toEqual([
        { id: 'u-1', email: 'ana@test.com', username: 'ana', firstName: 'Ana', paternalSurname: 'Lopez' },
      ]);
    });
  });
});

