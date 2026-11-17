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
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { SuperAdminGuard } from '../../common/guards/super-admin.guard.js';
import { GamificationSettings } from '../gamification/interfaces/gamification-settings.interface.js';
import { GamificationSettingsService } from '../gamification/services/gamification-settings.service.js';
import { AdminActivityItem, AdminStats, AdminUserItem } from './admin.types.js';
import {
  AdjustXpDto,
  AdminSearchQueryDto,
  UpdateActivityXpDto,
  UpdateGamificationSettingsDto,
  UpdateSystemRoleDto,
} from './dto/admin.dto.js';
import { AdminActivitiesService } from './services/admin-activities.service.js';
import { AdminStatsService } from './services/admin-stats.service.js';
import { AdminUsersService } from './services/admin-users.service.js';

/** Rutas de administración de la gamificación. Todas exigen rol SUPER_ADMIN vigente. */
@Controller('admin')
@UseGuards(SuperAdminGuard)
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly activities: AdminActivitiesService,
    private readonly settings: GamificationSettingsService,
    private readonly stats: AdminStatsService,
  ) {}

  @Get('stats')
  async getStats(): Promise<AdminStats> {
    return this.stats.getStats();
  }

  @Get('users')
  async listUsers(@Query() query: AdminSearchQueryDto): Promise<AdminUserItem[]> {
    return this.users.list(query.search);
  }

  @Post('users/:id/xp')
  @HttpCode(HttpStatus.OK)
  async adjustXp(
    @GetUser('userId') adminId: string,
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: AdjustXpDto,
  ): Promise<AdminUserItem> {
    return this.users.adjustXp(adminId, userId, dto.delta, dto.reason);
  }

  @Patch('users/:id/role')
  async updateRole(
    @GetUser('userId') adminId: string,
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateSystemRoleDto,
  ): Promise<AdminUserItem> {
    return this.users.updateRole(adminId, userId, dto.systemRole);
  }

  @Get('activities')
  async listActivities(@Query() query: AdminSearchQueryDto): Promise<AdminActivityItem[]> {
    return this.activities.list(query.search);
  }

  @Patch('activities/:id')
  async updateActivityXp(
    @Param('id', ParseUUIDPipe) activityId: string,
    @Body() dto: UpdateActivityXpDto,
  ): Promise<AdminActivityItem> {
    return this.activities.updateXp(activityId, dto.xpReward);
  }

  @Get('gamification')
  async getSettings(): Promise<GamificationSettings> {
    return this.settings.get();
  }

  @Put('gamification')
  async updateSettings(
    @GetUser('userId') adminId: string,
    @Body() dto: UpdateGamificationSettingsDto,
  ): Promise<GamificationSettings> {
    return this.settings.update(dto, adminId);
  }
}
