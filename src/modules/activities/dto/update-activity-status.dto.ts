import { IsIn, IsISO8601, IsOptional } from 'class-validator';
import { LogStatus } from '../../../common/enums/log-status.enum.js';

export const MOVABLE_STATUSES = [
  LogStatus.PENDING,
  LogStatus.IN_PROGRESS,
  LogStatus.IN_REVIEW,
] as const;

export class UpdateActivityStatusDto {
  @IsIn(MOVABLE_STATUSES)
  status: (typeof MOVABLE_STATUSES)[number];

  @IsISO8601({ strict: true })
  @IsOptional()
  executionDate?: string;
}
