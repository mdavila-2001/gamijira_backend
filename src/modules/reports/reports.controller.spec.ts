import { Test, TestingModule } from '@nestjs/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { DateRangeQueryDto } from './dto/date-range-query.dto.js';
import { MemberContributionDto } from './dto/member-contribution-response.dto.js';
import { ProjectSummaryResponseDto } from './dto/project-summary-response.dto.js';
import { ProjectTrendsResponseDto } from './dto/project-trends-response.dto.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

describe('ReportsController', () => {
  let controller: ReportsController;
  let service: {
    getProjectSummary: ReturnType<typeof vi.fn>;
    getProjectTrends: ReturnType<typeof vi.fn>;
    getMemberContributions: ReturnType<typeof vi.fn>;
    getActivityProgress: ReturnType<typeof vi.fn>;
  };

  const projectId = '123e4567-e89b-12d3-a456-426614174000';

  beforeEach(async () => {
    service = {
      getProjectSummary: vi.fn(),
      getProjectTrends: vi.fn(),
      getMemberContributions: vi.fn(),
      getActivityProgress: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReportsController],
      providers: [
        {
          provide: ReportsService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(ProjectRoleGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ReportsController>(ReportsController);
  });

  describe('getSummary', () => {
    it('should delegate to service.getProjectSummary and return summary DTO', async () => {
      const mockSummary: ProjectSummaryResponseDto = {
        projectId,
        totalActivities: 5,
        completedTasks: 6,
        pendingTasks: 3,
        inProgressTasks: 1,
        completionPercentage: 60.0,
        restExcusedTasks: 0,
        totalXpGenerated: 550,
        activeMembersCount: 4,
      };

      service.getProjectSummary.mockResolvedValue(mockSummary);

      const result = await controller.getSummary(projectId);
      expect(service.getProjectSummary).toHaveBeenCalledWith(projectId);
      expect(result).toEqual(mockSummary);
    });
  });

  describe('getTrends', () => {
    it('should delegate to service.getProjectTrends with query and return trends DTO', async () => {
      const query: DateRangeQueryDto = { from: '2026-10-25', to: '2026-10-31' };
      const mockTrends: ProjectTrendsResponseDto = {
        projectId,
        from: query.from,
        to: query.to,
        totalDataPoints: 1,
        series: [{ date: '2026-10-25', completedCount: 0, totalScheduledCount: 0, xpEarned: 0 }],
      };

      service.getProjectTrends.mockResolvedValue(mockTrends);

      const result = await controller.getTrends(projectId, query);
      expect(service.getProjectTrends).toHaveBeenCalledWith(projectId, query);
      expect(result).toEqual(mockTrends);
    });
  });

  describe('getMembers', () => {
    it('should delegate to service.getMemberContributions and return member list', async () => {
      const mockMembers: MemberContributionDto[] = [
        {
          userId: 'user-1',
          username: 'johndoe',
          fullName: 'John Doe',
          assignedTasksCount: 5,
          completedTasksCount: 3,
          completionPercentage: 60.0,
          totalXpContributed: 300,
          avatarLoadout: { skinTone: 's2', hairStyle: 'h1', hairColor: 'c1', accentKey: 'crimson', headgear: null, eyewear: null, frame: null },
        },
      ];

      service.getMemberContributions.mockResolvedValue(mockMembers);

      const result = await controller.getMembers(projectId);
      expect(service.getMemberContributions).toHaveBeenCalledWith(projectId);
      expect(result).toEqual(mockMembers);
    });
  });

  describe('getActivities', () => {
    it('should delegate to service.getActivityProgress and return the list', async () => {
      service.getActivityProgress.mockResolvedValue([]);

      const result = await controller.getActivities(projectId);

      expect(service.getActivityProgress).toHaveBeenCalledWith(projectId);
      expect(result).toEqual([]);
    });
  });
});
