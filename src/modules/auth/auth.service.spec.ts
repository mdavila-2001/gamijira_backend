import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { AUTH_MESSAGES } from '../../common/constants/auth-messages.constant.js';
import { SystemRole } from '../../common/enums/system-role.enum.js';
import {
  AuthenticatedUserResponse,
  CreatedUserResponse,
  UsersService,
} from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { JwtPayload } from './interfaces/jwt-payload.interface.js';

describe('AuthService', () => {
  let authService: AuthService;
  let usersService: {
    create: ReturnType<typeof vi.fn>;
    validateCredentials: ReturnType<typeof vi.fn>;
  };
  let jwtService: {
    signAsync: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    usersService = {
      create: vi.fn(),
      validateCredentials: vi.fn(),
    };
    jwtService = {
      signAsync: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: usersService,
        },
        {
          provide: JwtService,
          useValue: jwtService,
        },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('should successfully register a user with 4 name fields', async () => {
      const registerDto: RegisterDto = {
        email: 'danny@test.com',
        username: 'dannydav',
        password: 'SecurePassword123!',
        firstName: 'Danny',
        middleName: 'Marcelo',
        paternalSurname: 'Dávila',
        maternalSurname: 'Barrancos',
      };

      const createdUser: CreatedUserResponse = {
        id: 'user-uuid-1',
        email: 'danny@test.com',
        username: 'dannydav',
        firstName: 'Danny',
        middleName: 'Marcelo',
        paternalSurname: 'Dávila',
        maternalSurname: 'Barrancos',
        systemRole: SystemRole.USER,
        totalXp: 0,
        currentLevel: 1,
        createdAt: new Date('2026-11-01T20:00:00Z'),
      };

      usersService.create.mockResolvedValue(createdUser);

      const result = await authService.register(registerDto);

      expect(usersService.create).toHaveBeenCalledWith(registerDto);
      expect(result).toEqual(createdUser);
      expect(result).not.toHaveProperty('password_hash');
      expect(result).not.toHaveProperty('passwordHash');
    });
  });

  describe('login', () => {
    it('should throw UnauthorizedException when credentials are invalid', async () => {
      const loginDto: LoginDto = {
        email: 'user@test.com',
        password: 'WrongPassword!',
      };

      usersService.validateCredentials.mockResolvedValue(null);

      await expect(authService.login(loginDto)).rejects.toThrow(
        new UnauthorizedException(AUTH_MESSAGES.INVALID_CREDENTIALS),
      );
      expect(usersService.validateCredentials).toHaveBeenCalledWith(
        'user@test.com',
        'WrongPassword!',
      );
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });

    it('should emit a signed accessToken containing sub, email and systemRole in payload when passing LoginDto', async () => {
      const loginDto: LoginDto = {
        email: 'user@test.com',
        password: 'ValidPassword123!',
      };

      const authenticatedUser: AuthenticatedUserResponse = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'user@test.com',
        username: 'user_dev',
        firstName: 'Ana',
        middleName: null,
        paternalSurname: 'Lopez',
        maternalSurname: null,
        systemRole: SystemRole.USER,
        totalXp: 100,
        currentLevel: 2,
        currentStreak: 4,
        coinBalance: 25,
        isActive: true,
      };

      usersService.validateCredentials.mockResolvedValue(authenticatedUser);
      jwtService.signAsync.mockResolvedValue('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.signed-token');

      const result = await authService.login(loginDto);

      const expectedPayload: JwtPayload = {
        sub: '123e4567-e89b-12d3-a456-426614174000',
        email: 'user@test.com',
        systemRole: SystemRole.USER,
      };

      expect(jwtService.signAsync).toHaveBeenCalledWith(expectedPayload);
      expect(result).toEqual({
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.signed-token',
        user: {
          id: '123e4567-e89b-12d3-a456-426614174000',
          email: 'user@test.com',
          username: 'user_dev',
          firstName: 'Ana',
          middleName: null,
          paternalSurname: 'Lopez',
          maternalSurname: null,
          systemRole: SystemRole.USER,
          totalXp: 100,
          currentLevel: 2,
          currentStreak: 4,
          coinBalance: 25,
        },
      });
      expect(result.user).not.toHaveProperty('password_hash');
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('should generate signed JWT directly when passing an already authenticated user object', async () => {
      const authenticatedUser: AuthenticatedUserResponse = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        email: 'user@test.com',
        username: 'user_dev',
        firstName: 'Ana',
        middleName: null,
        paternalSurname: 'Lopez',
        maternalSurname: null,
        systemRole: SystemRole.USER,
        totalXp: 0,
        currentLevel: 1,
        currentStreak: 0,
        coinBalance: 25,
        isActive: true,
      };

      jwtService.signAsync.mockResolvedValue('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token-direct');

      const result = await authService.login(authenticatedUser);

      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: authenticatedUser.id,
        email: authenticatedUser.email,
        systemRole: authenticatedUser.systemRole,
      });
      expect(result).toEqual({
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token-direct',
        user: {
          id: authenticatedUser.id,
          email: authenticatedUser.email,
          username: authenticatedUser.username,
          firstName: authenticatedUser.firstName,
          middleName: authenticatedUser.middleName,
          paternalSurname: authenticatedUser.paternalSurname,
          maternalSurname: authenticatedUser.maternalSurname,
          systemRole: authenticatedUser.systemRole,
          totalXp: authenticatedUser.totalXp,
          currentLevel: authenticatedUser.currentLevel,
          currentStreak: authenticatedUser.currentStreak,
          coinBalance: authenticatedUser.coinBalance,
        },
      });
    });
  });
});

