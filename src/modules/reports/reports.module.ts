import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { ActivityLog } from '../activities/entities/activity-log.entity.js';
import { Activity } from '../activities/entities/activity.entity.js';
import { ProjectMember } from '../projects/entities/project-member.entity.js';
import { ActivitiesModule } from '../activities/activities.module.js';
import { Project } from '../projects/entities/project.entity.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Project, Activity, ActivityLog, ProjectMember]), ActivitiesModule],
  controllers: [ReportsController],
  providers: [ReportsService, ProjectRoleGuard],
  exports: [ReportsService],
})
export class ReportsModule {}

