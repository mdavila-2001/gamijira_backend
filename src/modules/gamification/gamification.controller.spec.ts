import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator.js';
import { GamificationController } from './gamification.controller.js';
import { GamificationSettings } from './interfaces/gamification-settings.interface.js';
import { GamificationSettingsService } from './services/gamification-settings.service.js';

describe('GamificationController', () => {
  const settings: GamificationSettings = {
    streakBonusPerDay: 0.05,
    maxStreakDays: 10,
    levelFactor: 0.2,
    coinRate: 0.5,
    dailyCoinCap: 200,
    minTaskAgeMinutes: 10,
    bossReward: 60,
  };

  async function build() {
    const service = { get: vi.fn().mockResolvedValue(settings) };
    const moduleRef = await Test.createTestingModule({
      controllers: [GamificationController],
      providers: [{ provide: GamificationSettingsService, useValue: service }],
    }).compile();
    return { controller: moduleRef.get(GamificationController), service };
  }

  it('devuelve las reglas vigentes (incluido el factor de nivel configurado)', async () => {
    const { controller, service } = await build();

    await expect(controller.getSettings()).resolves.toEqual(settings);
    expect(service.get).toHaveBeenCalledTimes(1);
  });

  it('no es pública: exige sesión (JwtAuthGuard global) pero no un rol especial', () => {
    const handler = GamificationController.prototype.getSettings;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, GamificationController)).toBeUndefined();
    expect(Reflect.getMetadata('__guards__', GamificationController)).toBeUndefined();
  });
});
