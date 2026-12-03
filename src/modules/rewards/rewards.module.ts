import { Module } from '@nestjs/common';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { ActivitiesModule } from '../activities/activities.module.js';
import { EconomyModule } from '../economy/economy.module.js';
import { ContractsController } from './contracts.controller.js';
import { ContractsService } from './contracts.service.js';
import { BossController, QuestsController } from './rewards.controller.js';
import { RewardsService } from './rewards.service.js';

@Module({
  imports: [ActivitiesModule, EconomyModule],
  controllers: [BossController, QuestsController, ContractsController],
  providers: [RewardsService, ContractsService, ProjectRoleGuard],
})
export class RewardsModule {}
