import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ProjectRoles } from '../../common/decorators/project-roles.decorator.js';
import { ProjectRole } from '../../common/enums/project-role.enum.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { ActivityProgressDto } from './dto/activity-progress-response.dto.js';
import { DateRangeQueryDto } from './dto/date-range-query.dto.js';
import { MemberContributionDto } from './dto/member-contribution-response.dto.js';
import { ProjectSummaryResponseDto } from './dto/project-summary-response.dto.js';
import { ProjectTrendsResponseDto } from './dto/project-trends-response.dto.js';
import { ReportsService } from './reports.service.js';

@Controller('projects/:projectId/reports')
@UseGuards(JwtAuthGuard, ProjectRoleGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('summary')
  @HttpCode(HttpStatus.OK)
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER, ProjectRole.VIEWER)
  async getSummary(
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<ProjectSummaryResponseDto> {
    return this.reportsService.getProjectSummary(projectId);
  }

  @Get('trends')
  @HttpCode(HttpStatus.OK)
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER, ProjectRole.VIEWER)
  async getTrends(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: DateRangeQueryDto,
  ): Promise<ProjectTrendsResponseDto> {
    return this.reportsService.getProjectTrends(projectId, query);
  }

  @Get('members')
  @HttpCode(HttpStatus.OK)
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER, ProjectRole.VIEWER)
  async getMembers(
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<MemberContributionDto[]> {
    return this.reportsService.getMemberContributions(projectId);
  }

  @Get('activities')
  @HttpCode(HttpStatus.OK)
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER, ProjectRole.VIEWER)
  async getActivities(
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<ActivityProgressDto[]> {
    return this.reportsService.getActivityProgress(projectId);
  }
}
