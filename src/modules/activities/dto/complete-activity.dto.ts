import { IsISO8601, IsOptional } from 'class-validator';
import { ACTIVITY_MESSAGES } from '../../../common/constants/activity-messages.constant.js';

export class CompleteActivityDto {
  @IsISO8601({ strict: true }, { message: ACTIVITY_MESSAGES.INVALID_DATE_FORMAT })
  @IsOptional()
  executionDate?: string;
}

