import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { EconomyModule } from '../economy/economy.module.js';
import { GamificationModule } from '../gamification/gamification.module.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { ActivitiesController } from './activities.controller.js';
import { ActivityLog } from './entities/activity-log.entity.js';
import { Activity } from './entities/activity.entity.js';
import { MyActivitiesController } from './my-activities.controller.js';
import { ActivitiesService } from './services/activities.service.js';
import { RecurrenceEvaluatorService } from './services/recurrence-evaluator.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Activity, ActivityLog, ProjectMember]),
    GamificationModule,
    EconomyModule,
  ],
  controllers: [ActivitiesController, MyActivitiesController],
  providers: [ActivitiesService, RecurrenceEvaluatorService, ProjectRoleGuard],
  exports: [ActivitiesService, RecurrenceEvaluatorService],
})
export class ActivitiesModule {}
