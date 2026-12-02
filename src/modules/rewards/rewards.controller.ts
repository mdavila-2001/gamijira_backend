import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { ProjectRoles } from '../../common/decorators/project-roles.decorator.js';
import { ProjectRole } from '../../common/enums/project-role.enum.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ProjectRoleGuard } from '../../common/guards/project-role.guard.js';
import { QuestView } from './quests.rules.js';
import { BossView, ClaimResult, RewardsService } from './rewards.service.js';

@Controller('projects/:projectId/boss')
@UseGuards(JwtAuthGuard, ProjectRoleGuard)
export class BossController {
  constructor(private readonly rewards: RewardsService) {}

  @Get()
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER, ProjectRole.VIEWER)
  @HttpCode(HttpStatus.OK)
  getBoss(@Param('projectId', ParseUUIDPipe) projectId: string, @GetUser('userId') userId: string): Promise<BossView> {
    return this.rewards.getBoss(projectId, userId);
  }

  @Post('claim')
  @ProjectRoles(ProjectRole.OWNER, ProjectRole.MEMBER)
  @HttpCode(HttpStatus.OK)
  claim(@Param('projectId', ParseUUIDPipe) projectId: string, @GetUser('userId') userId: string): Promise<ClaimResult> {
    return this.rewards.claimBoss(projectId, userId);
  }
}

@Controller('quests')
export class QuestsController {
  constructor(private readonly rewards: RewardsService) {}

  @Get('today')
  @HttpCode(HttpStatus.OK)
  getToday(@GetUser('userId') userId: string): Promise<QuestView[]> {
    return this.rewards.getQuests(userId);
  }

  @Post(':code/claim')
  @HttpCode(HttpStatus.OK)
  claim(@GetUser('userId') userId: string, @Param('code') code: string): Promise<ClaimResult> {
    return this.rewards.claimQuest(userId, code);
  }
}
