import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { PROJECT_MESSAGES } from '../../common/constants/project-messages.constant.js';
import { ProjectRole } from '../../common/enums/project-role.enum.js';
import { AddMemberDto } from './dto/add-member.dto.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import {
  ProjectDetailResponse,
  UserProjectSummary,
} from './dto/project-response.dto.js';
import { ActivitiesService } from '../activities/services/activities.service.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';
import { ProjectsRepository } from './projects.repository.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let dataSource: {
    transaction: ReturnType<typeof vi.fn>;
  };
  let activitiesService: {
    ensureLogsForProjects: ReturnType<typeof vi.fn>;
    getTodayIsoString: ReturnType<typeof vi.fn>;
  };
  let repository: {
    getUserProjects: ReturnType<typeof vi.fn>;
    findProjectByIdWithMembers: ReturnType<typeof vi.fn>;
    checkUserExists: ReturnType<typeof vi.fn>;
    findMemberRecord: ReturnType<typeof vi.fn>;
    addMember: ReturnType<typeof vi.fn>;
    deleteMember: ReturnType<typeof vi.fn>;
    findProjectById: ReturnType<typeof vi.fn>;
    saveProject: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    dataSource = {
      transaction: vi.fn(),
    };
    activitiesService = {
      ensureLogsForProjects: vi.fn().mockResolvedValue(0),
      getTodayIsoString: vi.fn().mockReturnValue('2026-11-19'),
    };
    repository = {
      getUserProjects: vi.fn(),
      findProjectByIdWithMembers: vi.fn(),
      checkUserExists: vi.fn(),
      findMemberRecord: vi.fn(),
      addMember: vi.fn(),
      deleteMember: vi.fn(),
      findProjectById: vi.fn(),
      saveProject: vi.fn(),
    };

    service = new ProjectsService(
      dataSource as unknown as DataSource,
      repository as unknown as ProjectsRepository,
      activitiesService as unknown as ActivitiesService,
    );
  });

  describe('createProject', () => {
    it('should atomically create a project with OWNER membership on transaction commit', async () => {
      // Given: Un usuario autenticado con ID usr-10 y un DTO válido
      const userId = '123e4567-e89b-12d3-a456-426614174000';
      const dto: CreateProjectDto = {
        name: 'Plataforma Gamificada',
        description: 'Proyecto de gamificación',
      };

      const mockSavedProject: Project = {
        id: 'proj-uuid-1',
        name: dto.name,
        description: dto.description ?? null,
        ownerId: userId,
        isArchived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const mockSavedMember: ProjectMember = {
        id: 'member-uuid-1',
        projectId: mockSavedProject.id,
        userId,
        role: ProjectRole.OWNER,
        joinedAt: new Date(),
      };

      const createMock = vi.fn((_entityClass, data) => data);
      const saveMock = vi.fn((entityClass) => {
        if (entityClass === Project) {
          return Promise.resolve(mockSavedProject);
        }
        return Promise.resolve(mockSavedMember);
      });

      const mockManager = {
        create: createMock,
        save: saveMock,
      } as unknown as EntityManager;

      dataSource.transaction.mockImplementation(async (callback) => callback(mockManager));

      // When: Se ejecuta projectsService.createProject
      const result = await service.createProject(userId, dto);

      // Then: Se confirma la ejecución de creación de proyecto y miembro OWNER
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(createMock).toHaveBeenCalledWith(Project, {
        name: dto.name,
        description: dto.description,
        ownerId: userId,
        isArchived: false,
      });
      expect(createMock).toHaveBeenCalledWith(ProjectMember, {
        projectId: mockSavedProject.id,
        userId,
        role: ProjectRole.OWNER,
      });
      expect(result).toEqual(mockSavedProject);
    });

    it('should rollback transaction when project member insertion fails', async () => {
      // Given: Inserción de proyecto exitosa, pero error al insertar miembro
      const userId = '123e4567-e89b-12d3-a456-426614174000';
      const dto: CreateProjectDto = { name: 'Failing Project' };

      const createMock = vi.fn((_entityClass, data) => data);
      const saveMock = vi.fn((entityClass) => {
        if (entityClass === Project) {
          return Promise.resolve({
            id: 'proj-1',
            name: dto.name,
            description: null,
            ownerId: userId,
            isArchived: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
        throw new Error('Database disk error during member insert');
      });

      const mockManager = {
        create: createMock,
        save: saveMock,
      } as unknown as EntityManager;

      dataSource.transaction.mockImplementation(async (callback) => callback(mockManager));

      // When & Then: La transacción arroja error y no finaliza
      await expect(service.createProject(userId, dto)).rejects.toThrow(
        'Database disk error during member insert',
      );
    });
  });

  describe('findAllUserProjects', () => {
    it('should return all projects where the user is an active member', async () => {
      const userId = 'user-uuid';
      const mockProjects: UserProjectSummary[] = [
        {
          id: 'proj-1',
          name: 'Project 1',
          description: null,
          ownerId: userId,
          isArchived: false,
          myRole: ProjectRole.OWNER,
          createdAt: new Date(),
          membersCount: 3,
        },
      ];

      repository.getUserProjects.mockResolvedValue(mockProjects);

      const result = await service.findAllUserProjects(userId);
      expect(result).toEqual(mockProjects);
      expect(repository.getUserProjects).toHaveBeenCalledWith(userId);
    });

    const project = (id: string, completed: number, total: number): UserProjectSummary => ({
      id,
      name: id,
      description: null,
      ownerId: 'user-uuid',
      isArchived: false,
      myRole: ProjectRole.OWNER,
      createdAt: new Date(),
      membersCount: 1,
      completedTasksCount: completed,
      totalTasksCount: total,
    });

    it('should backfill the logs of all the user projects in one call before counting progress', async () => {
      repository.getUserProjects.mockResolvedValue([project('p1', 0, 0), project('p2', 0, 0)]);

      await service.findAllUserProjects('user-uuid');

      expect(activitiesService.ensureLogsForProjects).toHaveBeenCalledTimes(1);
      expect(activitiesService.ensureLogsForProjects).toHaveBeenCalledWith(
        ['p1', 'p2'],
        '0000-01-01',
        '2026-11-19',
      );
    });

    it('should query again only when the backfill created new logs, so the counts include them', async () => {
      repository.getUserProjects
        .mockResolvedValueOnce([project('p1', 0, 0)])
        .mockResolvedValueOnce([project('p1', 0, 5)]);
      activitiesService.ensureLogsForProjects.mockResolvedValue(5);

      const result = await service.findAllUserProjects('user-uuid');

      expect(repository.getUserProjects).toHaveBeenCalledTimes(2);
      expect(result[0].totalTasksCount).toBe(5);
    });

    it('should not query twice when every log already existed', async () => {
      repository.getUserProjects.mockResolvedValue([project('p1', 1, 5)]);
      activitiesService.ensureLogsForProjects.mockResolvedValue(0);

      await service.findAllUserProjects('user-uuid');

      expect(repository.getUserProjects).toHaveBeenCalledTimes(1);
    });

    it('should skip the backfill when the user has no projects', async () => {
      repository.getUserProjects.mockResolvedValue([]);

      const result = await service.findAllUserProjects('user-uuid');

      expect(result).toEqual([]);
      expect(activitiesService.ensureLogsForProjects).not.toHaveBeenCalled();
    });
  });

  describe('findProjectById', () => {
    it('should throw ForbiddenException if user is not a member of the project', async () => {
      repository.findMemberRecord.mockResolvedValue(null);

      await expect(service.findProjectById('proj-1', 'user-1')).rejects.toThrow(
        new ForbiddenException(PROJECT_MESSAGES.NOT_PROJECT_MEMBER),
      );
    });

    it('should throw NotFoundException if project details cannot be found', async () => {
      repository.findMemberRecord.mockResolvedValue({ id: 'm1' });
      repository.findProjectByIdWithMembers.mockResolvedValue(null);

      await expect(service.findProjectById('proj-1', 'user-1')).rejects.toThrow(
        new NotFoundException(PROJECT_MESSAGES.PROJECT_NOT_FOUND),
      );
    });

    it('should return project detail when user is a member and project exists', async () => {
      const mockDetail: ProjectDetailResponse = {
        id: 'proj-1',
        name: 'Gamification Project',
        description: null,
        ownerId: 'user-1',
        isArchived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        members: [],
      };

      repository.findMemberRecord.mockResolvedValue({ id: 'm1' });
      repository.findProjectByIdWithMembers.mockResolvedValue(mockDetail);

      const result = await service.findProjectById('proj-1', 'user-1');
      expect(result).toEqual(mockDetail);
    });
  });

  describe('addMember', () => {
    it('should throw NotFoundException if target user does not exist', async () => {
      repository.checkUserExists.mockResolvedValue(false);

      const dto: AddMemberDto = { userId: 'non-existing-user' };
      await expect(service.addMember('proj-1', dto)).rejects.toThrow(
        new NotFoundException(PROJECT_MESSAGES.TARGET_USER_NOT_FOUND),
      );
    });

    it('should successfully add a member to the project', async () => {
      repository.checkUserExists.mockResolvedValue(true);
      const mockMember: ProjectMember = {
        id: 'member-1',
        projectId: 'proj-1',
        userId: 'user-2',
        role: ProjectRole.MEMBER,
        joinedAt: new Date(),
      };
      repository.addMember.mockResolvedValue(mockMember);

      const result = await service.addMember('proj-1', { userId: 'user-2' });
      expect(result).toEqual(mockMember);
      expect(repository.addMember).toHaveBeenCalledWith(
        'proj-1',
        'user-2',
        ProjectRole.MEMBER,
      );
    });

    it('should catch PostgreSQL unique violation 23505 and throw ConflictException', async () => {
      // Given: Un usuario que ya pertenece al proyecto
      repository.checkUserExists.mockResolvedValue(true);
      const postgresDuplicateError = {
        code: '23505',
        detail: 'Key (project_id, user_id) already exists.',
      };
      repository.addMember.mockRejectedValue(postgresDuplicateError);

      // When & Then: Lanza ConflictException
      await expect(service.addMember('proj-1', { userId: 'user-2' })).rejects.toThrow(
        new ConflictException(PROJECT_MESSAGES.USER_ALREADY_MEMBER),
      );
    });
  });

  describe('removeMember', () => {
    it('should throw NotFoundException if membership record does not exist', async () => {
      repository.findMemberRecord.mockResolvedValue(null);

      await expect(service.removeMember('proj-1', 'user-2')).rejects.toThrow(
        new NotFoundException(PROJECT_MESSAGES.MEMBER_NOT_FOUND),
      );
    });

    it('should throw BadRequestException if attempting to remove OWNER', async () => {
      // Given: Una membresía con rol OWNER
      repository.findMemberRecord.mockResolvedValue({
        id: 'm1',
        role: ProjectRole.OWNER,
      });

      // When & Then: Lanza BadRequestException
      await expect(service.removeMember('proj-1', 'owner-user')).rejects.toThrow(
        new BadRequestException(PROJECT_MESSAGES.CANNOT_REMOVE_OWNER),
      );
    });

    it('should successfully delete non-owner membership record', async () => {
      repository.findMemberRecord.mockResolvedValue({
        id: 'm1',
        role: ProjectRole.MEMBER,
      });
      repository.deleteMember.mockResolvedValue(undefined);

      await service.removeMember('proj-1', 'user-2');
      expect(repository.deleteMember).toHaveBeenCalledWith('m1');
    });
  });

  describe('updateProject', () => {
    it('should throw NotFoundException if project does not exist', async () => {
      repository.findProjectById.mockResolvedValue(null);

      await expect(
        service.updateProject('proj-1', { name: 'New Name' }),
      ).rejects.toThrow(new NotFoundException(PROJECT_MESSAGES.PROJECT_NOT_FOUND));
    });

    it('should update project fields and save', async () => {
      const existing: Project = {
        id: 'proj-1',
        name: 'Old Name',
        description: 'Old Desc',
        ownerId: 'u1',
        isArchived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      repository.findProjectById.mockResolvedValue(existing);
      repository.saveProject.mockImplementation(async (p: Project) => p);

      const updated = await service.updateProject('proj-1', {
        name: 'Updated Name',
        isArchived: true,
      });

      expect(updated.name).toBe('Updated Name');
      expect(updated.isArchived).toBe(true);
      expect(repository.saveProject).toHaveBeenCalled();
    });
  });
});
