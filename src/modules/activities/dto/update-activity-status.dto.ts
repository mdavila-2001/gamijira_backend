import { IsIn, IsISO8601, IsOptional } from 'class-validator';
import { ACTIVITY_MESSAGES } from '../../../common/constants/activity-messages.constant.js';
import { LogStatus } from '../../../common/enums/log-status.enum.js';

export const MOVABLE_STATUSES = [
  LogStatus.PENDING,
  LogStatus.IN_PROGRESS,
  LogStatus.IN_REVIEW,
] as const;

export class UpdateActivityStatusDto {
  @IsIn(MOVABLE_STATUSES, { message: 'El estado seleccionado no es válido.' })
  status: (typeof MOVABLE_STATUSES)[number];

  @IsISO8601({ strict: true }, { message: ACTIVITY_MESSAGES.INVALID_DATE_FORMAT })
  @IsOptional()
  executionDate?: string;
}
