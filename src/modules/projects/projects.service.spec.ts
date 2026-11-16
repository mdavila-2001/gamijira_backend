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
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';
import { ProjectsRepository } from './projects.repository.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let dataSource: {
    transaction: ReturnType<typeof vi.fn>;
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
