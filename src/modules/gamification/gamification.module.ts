import { Module } from '@nestjs/common';
import { GamificationController } from './gamification.controller.js';
import { GamificationSettingsService } from './services/gamification-settings.service.js';
import { GamificationCalculatorService } from './services/gamification-calculator.service.js';

@Module({
  controllers: [GamificationController],
  providers: [GamificationCalculatorService, GamificationSettingsService],
  exports: [GamificationCalculatorService, GamificationSettingsService],
})
export class GamificationModule {}

