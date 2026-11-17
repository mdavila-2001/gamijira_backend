import { Module } from '@nestjs/common';
import { SuperAdminGuard } from '../../common/guards/super-admin.guard.js';
import { GamificationModule } from '../gamification/gamification.module.js';
import { AdminController } from './admin.controller.js';
import { AdminActivitiesService } from './services/admin-activities.service.js';
import { AdminStatsService } from './services/admin-stats.service.js';
import { AdminUsersService } from './services/admin-users.service.js';

@Module({
  imports: [GamificationModule],
  controllers: [AdminController],
  providers: [AdminUsersService, AdminActivitiesService, AdminStatsService, SuperAdminGuard],
})
export class AdminModule {}
