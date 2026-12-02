import { Module } from '@nestjs/common';
import { EconomyModule } from '../economy/economy.module.js';
import { GamificationModule } from '../gamification/gamification.module.js';
import { CompanionController } from './companion.controller.js';
import { CompanionService } from './companion.service.js';

@Module({
  imports: [EconomyModule, GamificationModule],
  controllers: [CompanionController],
  providers: [CompanionService],
})
export class CompanionModule {}
