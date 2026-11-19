import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { ActivitiesModule } from '../activities/activities.module.js';
import { User } from '../users/entities/user.entity.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsRepository } from './projects.repository.js';
import { ProjectsService } from './projects.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Project, ProjectMember, User]), ActivitiesModule],
  controllers: [ProjectsController],
  providers: [ProjectsRepository, ProjectsService, ProjectRoleGuard],
  exports: [ProjectsService, ProjectsRepository],
})
export class ProjectsModule {}

