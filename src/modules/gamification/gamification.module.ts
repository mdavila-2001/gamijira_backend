import { Module } from '@nestjs/common';
import { GamificationSettingsService } from './services/gamification-settings.service.js';
import { GamificationCalculatorService } from './services/gamification-calculator.service.js';

@Module({
  providers: [GamificationCalculatorService, GamificationSettingsService],
  exports: [GamificationCalculatorService, GamificationSettingsService],
})
export class GamificationModule {}

