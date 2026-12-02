import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AUTH_MESSAGES } from '../../common/constants/auth-messages.constant.js';
import {
  AuthenticatedUserResponse,
  CreatedUserResponse,
  UsersService,
} from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { AuthResponse } from './interfaces/auth-response.interface.js';
import { JwtPayload } from './interfaces/jwt-payload.interface.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(registerDto: RegisterDto): Promise<CreatedUserResponse> {
    return this.usersService.create(registerDto);
  }

  async login(input: LoginDto | AuthenticatedUserResponse): Promise<AuthResponse> {
    const user = await this.resolveUser(input);

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      systemRole: user.systemRole,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        firstName: user.firstName,
        middleName: user.middleName,
        paternalSurname: user.paternalSurname,
        maternalSurname: user.maternalSurname,
        systemRole: user.systemRole,
        totalXp: user.totalXp,
        currentLevel: user.currentLevel,
        currentStreak: user.currentStreak,
        coinBalance: user.coinBalance,
      },
    };
  }

  private async resolveUser(
    input: LoginDto | AuthenticatedUserResponse,
  ): Promise<AuthenticatedUserResponse> {
    if (!('password' in input)) {
      return input;
    }

    const validatedUser = await this.usersService.validateCredentials(
      input.email,
      input.password,
    );

    if (!validatedUser) {
      throw new UnauthorizedException(AUTH_MESSAGES.INVALID_CREDENTIALS);
    }

    return validatedUser;
  }
}

