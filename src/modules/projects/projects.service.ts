import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActivitiesService } from '../activities/services/activities.service.js';
import { PROJECT_MESSAGES } from '../../common/constants/project-messages.constant.js';
import { ProjectRole } from '../../common/enums/project-role.enum.js';
import { AddMemberDto } from './dto/add-member.dto.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import {
  ProjectDetailResponse,
  UserProjectSummary,
} from './dto/project-response.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';
import { ProjectsRepository } from './projects.repository.js';

interface PostgresError {
  code?: string;
  message?: string;
}

function isPostgresError(error: unknown): error is PostgresError {
  return typeof error === 'object' && error !== null && 'code' in error;
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly projectsRepository: ProjectsRepository,
    private readonly activitiesService: ActivitiesService,
  ) {}

  async createProject(userId: string, dto: CreateProjectDto): Promise<Project> {
    return this.dataSource.transaction(async (manager) => {
      const projectEntity = manager.create(Project, {
        name: dto.name,
        description: dto.description ?? null,
        ownerId: userId,
        isArchived: false,
      });

      const savedProject = await manager.save(Project, projectEntity);

      const memberEntity = manager.create(ProjectMember, {
        projectId: savedProject.id,
        userId,
        role: ProjectRole.OWNER,
      });

      await manager.save(ProjectMember, memberEntity);

      return savedProject;
    });
  }

  async findAllUserProjects(userId: string): Promise<UserProjectSummary[]> {
    const projects = await this.projectsRepository.getUserProjects(userId);
    if (projects.length === 0) {
      return projects;
    }

    // El progreso de cada tarjeta cuenta logs: se rellenan los días que nadie
    // abrió para que coincida con lo que muestran los reportes. Solo se vuelve
    // a consultar si se creó algún log nuevo.
    const created = await this.activitiesService.ensureLogsForProjects(
      projects.map((p) => p.id),
      '0000-01-01',
      this.activitiesService.getTodayIsoString(),
    );
    return created > 0 ? this.projectsRepository.getUserProjects(userId) : projects;
  }

  async findProjectById(projectId: string, userId: string): Promise<ProjectDetailResponse> {
    const membership = await this.projectsRepository.findMemberRecord(projectId, userId);
    if (!membership) {
      throw new ForbiddenException(PROJECT_MESSAGES.NOT_PROJECT_MEMBER);
    }

    const projectDetail = await this.projectsRepository.findProjectByIdWithMembers(projectId);
    if (!projectDetail) {
      throw new NotFoundException(PROJECT_MESSAGES.PROJECT_NOT_FOUND);
    }

    return projectDetail;
  }

  async addMember(projectId: string, dto: AddMemberDto): Promise<ProjectMember> {
    const userExists = await this.projectsRepository.checkUserExists(dto.userId);
    if (!userExists) {
      throw new NotFoundException(PROJECT_MESSAGES.TARGET_USER_NOT_FOUND);
    }

    const assignedRole = dto.role ?? ProjectRole.MEMBER;

    try {
      return await this.projectsRepository.addMember(projectId, dto.userId, assignedRole);
    } catch (error: unknown) {
      if (isPostgresError(error) && error.code === '23505') {
        throw new ConflictException(PROJECT_MESSAGES.USER_ALREADY_MEMBER);
      }
      throw error;
    }
  }

  async removeMember(projectId: string, targetUserId: string): Promise<void> {
    const membership = await this.projectsRepository.findMemberRecord(projectId, targetUserId);
    if (!membership) {
      throw new NotFoundException(PROJECT_MESSAGES.MEMBER_NOT_FOUND);
    }

    if (membership.role === ProjectRole.OWNER) {
      throw new BadRequestException(PROJECT_MESSAGES.CANNOT_REMOVE_OWNER);
    }

    await this.projectsRepository.deleteMember(membership.id);
  }

  async updateProject(projectId: string, dto: UpdateProjectDto): Promise<Project> {
    const project = await this.projectsRepository.findProjectById(projectId);
    if (!project) {
      throw new NotFoundException(PROJECT_MESSAGES.PROJECT_NOT_FOUND);
    }

    if (dto.name !== undefined) {
      project.name = dto.name;
    }
    if (dto.description !== undefined) {
      project.description = dto.description;
    }
    if (dto.isArchived !== undefined) {
      project.isArchived = dto.isArchived;
    }

    return this.projectsRepository.saveProject(project);
  }
}

