import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { ProjectRoles } from '../../common/decorators/project-roles.decorator.js';
import { ProjectRole } from '../../common/enums/project-role.enum.js';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { AddMemberDto } from './dto/add-member.dto.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import {
  ProjectDetailResponse,
  UserProjectSummary,
} from './dto/project-response.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';
import { ProjectsService } from './projects.service.js';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createProject(
    @GetUser('userId') userId: string,
    @Body() dto: CreateProjectDto,
  ): Promise<Project> {
    return this.projectsService.createProject(userId, dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAllUserProjects(
    @GetUser('userId') userId: string,
  ): Promise<UserProjectSummary[]> {
    return this.projectsService.findAllUserProjects(userId);
  }

  @Get(':id')
  @UseGuards(ProjectRoleGuard)
  @HttpCode(HttpStatus.OK)
  async findProjectById(
    @Param('id', ParseUUIDPipe) id: string,
    @GetUser('userId') userId: string,
  ): Promise<ProjectDetailResponse> {
    return this.projectsService.findProjectById(id, userId);
  }

  @Patch(':id')
  @UseGuards(ProjectRoleGuard)
  @ProjectRoles(ProjectRole.OWNER)
  @HttpCode(HttpStatus.OK)
  async updateProject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
  ): Promise<Project> {
    return this.projectsService.updateProject(id, dto);
  }

  @Post(':id/members')
  @UseGuards(ProjectRoleGuard)
  @ProjectRoles(ProjectRole.OWNER)
  @HttpCode(HttpStatus.CREATED)
  async addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMemberDto,
  ): Promise<ProjectMember> {
    return this.projectsService.addMember(id, dto);
  }

  @Delete(':id/members/:userId')
  @UseGuards(ProjectRoleGuard)
  @ProjectRoles(ProjectRole.OWNER)
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
  ): Promise<void> {
    await this.projectsService.removeMember(id, targetUserId);
  }
}

