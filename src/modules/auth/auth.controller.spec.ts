import { ThrottlerGuard } from '@nestjs/throttler';
import { Test, TestingModule } from '@nestjs/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { SystemRole } from '../../common/enums/system-role.enum.js';
import { CreatedUserResponse } from '../users/users.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { AuthResponse } from './interfaces/auth-response.interface.js';

describe('AuthController', () => {
  let authController: AuthController;
  let authService: {
    register: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    authService = {
      register: vi.fn(),
      login: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authService,
        },
      ],
    })
      // El límite de intentos se prueba aparte (auth-throttling.spec.ts).
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    authController = module.get<AuthController>(AuthController);
  });

  describe('register', () => {
    it('should register a new user and return user data', async () => {
      const registerDto: RegisterDto = {
        email: 'test@example.com',
        username: 'testuser',
        password: 'Password123!',
        firstName: 'Test',
        paternalSurname: 'User',
      };

      const expectedResponse: CreatedUserResponse = {
        id: 'user-uuid',
        email: 'test@example.com',
        username: 'testuser',
        firstName: 'Test',
        middleName: null,
        paternalSurname: 'User',
        maternalSurname: null,
        systemRole: SystemRole.USER,
        totalXp: 0,
        currentLevel: 1,
        createdAt: new Date(),
      };

      authService.register.mockResolvedValue(expectedResponse);

      const result = await authController.register(registerDto);

      expect(authService.register).toHaveBeenCalledWith(registerDto);
      expect(result).toEqual(expectedResponse);
    });
  });

  describe('login', () => {
    it('should authenticate user and return access token', async () => {
      const loginDto: LoginDto = {
        email: 'test@example.com',
        password: 'Password123!',
      };

      const expectedResponse: AuthResponse = {
        accessToken: 'signed.jwt.token',
        user: {
          id: 'user-uuid',
          email: 'test@example.com',
          username: 'testuser',
          firstName: 'Test',
          middleName: null,
          paternalSurname: 'User',
          maternalSurname: null,
          systemRole: SystemRole.USER,
          totalXp: 0,
          currentLevel: 1,
          currentStreak: 0,
        },
      };

      authService.login.mockResolvedValue(expectedResponse);

      const result = await authController.login(loginDto);

      expect(authService.login).toHaveBeenCalledWith(loginDto);
      expect(result).toEqual(expectedResponse);
    });
  });
});

