import { Module } from '@nestjs/common';
import { GamificationCalculatorService } from './services/gamification-calculator.service.js';

@Module({
  providers: [GamificationCalculatorService],
  exports: [GamificationCalculatorService],
})
export class GamificationModule {}

