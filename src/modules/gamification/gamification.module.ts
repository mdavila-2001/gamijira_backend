import { Module } from '@nestjs/common';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';
import { GamificationController } from './gamification.controller.js';
import { GamificationSettingsService } from './services/gamification-settings.service.js';
import { GamificationCalculatorService } from './services/gamification-calculator.service.js';

@Module({
  controllers: [GamificationController, ProfileController],
  providers: [GamificationCalculatorService, GamificationSettingsService, ProfileService],
  exports: [GamificationCalculatorService, GamificationSettingsService],
})
export class GamificationModule {}

