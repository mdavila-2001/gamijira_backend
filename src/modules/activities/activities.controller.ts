import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { ProjectRoles } from '../../common/decorators/project-roles.decorator.js';
import { ProjectRole } from '../../common/enums/project-role.enum.js';
import { SystemRole } from '../../common/enums/system-role.enum.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { ProjectActivityItem, TodayActivityItem } from './dto/activity-response.dto.js';
import { CompleteActivityDto } from './dto/complete-activity.dto.js';
import { CompletionResponseDto } from './dto/completion-response.dto.js';
import { ActivityStatusResponseDto } from './dto/activity-status-response.dto.js';
import { CreateActivityDto } from './dto/create-activity.dto.js';
import { UpdateActivityDto } from './dto/update-activity.dto.js';
import { UpdateActivityStatusDto } from './dto/update-activity-status.dto.js';
import { TodayActivitiesQueryDto } from './dto/today-activities-query.dto.js';
import { Activity } from './entities/activity.entity.js';
import { ActivitiesService } from './services/activities.service.js';

@Controller('projects/:projectId/activities')
@UseGuards(JwtAuthGuard, ProjectRoleGuard)
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Post()
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @GetUser('systemRole') systemRole: SystemRole,
    @Body() dto: CreateActivityDto,
  ): Promise<Activity> {
    return this.activitiesService.createActivity(projectId, dto, systemRole);
  }

  @Get()
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER, ProjectRole.VIEWER)
  @HttpCode(HttpStatus.OK)
  async listAll(
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<ProjectActivityItem[]> {
    return this.activitiesService.listProjectActivities(projectId);
  }

  @Get('today')
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER, ProjectRole.VIEWER)
  @HttpCode(HttpStatus.OK)
  async getToday(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: TodayActivitiesQueryDto,
  ): Promise<TodayActivityItem[]> {
    return this.activitiesService.getTodayActivities(projectId, query.date);
  }

  @Post(':activityId/complete')
  @HttpCode(HttpStatus.OK)
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER)
  async complete(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @GetUser('userId') userId: string,
    @Body() dto: CompleteActivityDto,
  ): Promise<CompletionResponseDto> {
    return this.activitiesService.completeActivity(projectId, activityId, userId, dto);
  }

  @Patch(':activityId')
  @HttpCode(HttpStatus.OK)
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER)
  async update(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @GetUser('systemRole') systemRole: SystemRole,
    @Body() dto: UpdateActivityDto,
  ): Promise<Activity> {
    return this.activitiesService.updateActivity(projectId, activityId, dto, systemRole);
  }

  @Patch(':activityId/status')
  @HttpCode(HttpStatus.OK)
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER)
  async updateStatus(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @GetUser('userId') userId: string,
    @Body() dto: UpdateActivityStatusDto,
  ): Promise<ActivityStatusResponseDto> {
    return this.activitiesService.updateActivityStatus(projectId, activityId, userId, dto);
  }
}
