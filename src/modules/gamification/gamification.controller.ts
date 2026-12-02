import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { GamificationSettings } from './interfaces/gamification-settings.interface.js';
import { GamificationSettingsService } from './services/gamification-settings.service.js';

/**
 * Lectura de las reglas de gamificación para cualquier usuario autenticado
 * (la edición sigue siendo exclusiva del administrador en /admin/gamification).
 * El cliente las necesita, por ejemplo, para calcular el avance dentro del nivel.
 */
@Controller('gamification')
export class GamificationController {
  constructor(private readonly settings: GamificationSettingsService) {}

  @Get('settings')
  @HttpCode(HttpStatus.OK)
  async getSettings(): Promise<GamificationSettings> {
    return this.settings.get();
  }
}
