import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { TodayActivityItem } from './dto/activity-response.dto.js';
import { TodayActivitiesQueryDto } from './dto/today-activities-query.dto.js';
import { ActivitiesService } from './services/activities.service.js';

@Controller('activities')
@UseGuards(JwtAuthGuard)
export class MyActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get('my-daily')
  @HttpCode(HttpStatus.OK)
  async getMyDaily(
    @GetUser('userId') userId: string,
    @Query() query: TodayActivitiesQueryDto,
  ): Promise<TodayActivityItem[]> {
    return this.activitiesService.getMyDailyActivities(userId, query.date);
  }
}
