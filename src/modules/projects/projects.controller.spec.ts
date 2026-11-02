import { Test, TestingModule } from '@nestjs/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { ProjectRole } from '../../common/enums/project-role.enum.js';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { AddMemberDto } from './dto/add-member.dto.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import {
  ProjectDetailResponse,
  UserProjectSummary,
} from './dto/project-response.dto.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsController', () => {
  let controller: ProjectsController;
  let service: {
    createProject: ReturnType<typeof vi.fn>;
    findAllUserProjects: ReturnType<typeof vi.fn>;
    findProjectById: ReturnType<typeof vi.fn>;
    addMember: ReturnType<typeof vi.fn>;
    removeMember: ReturnType<typeof vi.fn>;
  };

  const userId = '123e4567-e89b-12d3-a456-426614174000';
  const projectId = '789e0123-e89b-12d3-a456-426614174999';

  beforeEach(async () => {
    service = {
      createProject: vi.fn(),
      findAllUserProjects: vi.fn(),
      findProjectById: vi.fn(),
      addMember: vi.fn(),
      removeMember: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProjectsController],
      providers: [
        {
          provide: ProjectsService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(ProjectRoleGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ProjectsController>(ProjectsController);
  });

  describe('createProject', () => {
    it('should call service.createProject and return the created project', async () => {
      const dto: CreateProjectDto = { name: 'New Project', description: 'Sample' };
      const createdProject: Project = {
        id: projectId,
        name: dto.name,
        description: dto.description ?? null,
        ownerId: userId,
        isArchived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      service.createProject.mockResolvedValue(createdProject);

      const result = await controller.createProject(userId, dto);
      expect(service.createProject).toHaveBeenCalledWith(userId, dto);
      expect(result).toEqual(createdProject);
    });
  });

  describe('findAllUserProjects', () => {
    it('should call service.findAllUserProjects and return array of summaries', async () => {
      const summaries: UserProjectSummary[] = [
        {
          id: projectId,
          name: 'Project 1',
          description: null,
          ownerId: userId,
          isArchived: false,
          myRole: ProjectRole.OWNER,
          createdAt: new Date(),
          membersCount: 2,
        },
      ];

      service.findAllUserProjects.mockResolvedValue(summaries);

      const result = await controller.findAllUserProjects(userId);
      expect(service.findAllUserProjects).toHaveBeenCalledWith(userId);
      expect(result).toEqual(summaries);
    });
  });

  describe('findProjectById', () => {
    it('should call service.findProjectById with id and userId', async () => {
      const detail: ProjectDetailResponse = {
        id: projectId,
        name: 'Project 1',
        description: null,
        ownerId: userId,
        isArchived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        members: [],
      };

      service.findProjectById.mockResolvedValue(detail);

      const result = await controller.findProjectById(projectId, userId);
      expect(service.findProjectById).toHaveBeenCalledWith(projectId, userId);
      expect(result).toEqual(detail);
    });
  });

  describe('addMember', () => {
    it('should call service.addMember with projectId and dto', async () => {
      const dto: AddMemberDto = {
        userId: '456e7890-e89b-12d3-a456-426614174111',
        role: ProjectRole.MEMBER,
      };

      const member: ProjectMember = {
        id: 'member-1',
        projectId,
        userId: dto.userId,
        role: ProjectRole.MEMBER,
        joinedAt: new Date(),
      };

      service.addMember.mockResolvedValue(member);

      const result = await controller.addMember(projectId, dto);
      expect(service.addMember).toHaveBeenCalledWith(projectId, dto);
      expect(result).toEqual(member);
    });
  });

  describe('removeMember', () => {
    it('should call service.removeMember with projectId and targetUserId', async () => {
      const targetUserId = '456e7890-e89b-12d3-a456-426614174111';
      service.removeMember.mockResolvedValue(undefined);

      await controller.removeMember(projectId, targetUserId);
      expect(service.removeMember).toHaveBeenCalledWith(projectId, targetUserId);
    });
  });
});
