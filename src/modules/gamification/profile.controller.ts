import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { ProfileService, ProfileSummary } from './profile.service.js';

@Controller('me')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  /** Maestrías del usuario autenticado (constancia, ejecución y colaboración). */
  @Get('profile-summary')
  @HttpCode(HttpStatus.OK)
  getSummary(@GetUser('userId') userId: string): Promise<ProfileSummary> {
    return this.profile.getSummary(userId);
  }
}
