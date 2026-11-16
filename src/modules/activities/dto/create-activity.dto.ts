import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ACTIVITY_MESSAGES } from '../../../common/constants/activity-messages.constant.js';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { RecurrencePatternDto } from './recurrence-pattern.dto.js';

export class CreateActivityDto {
  @IsUUID()
  @IsOptional()
  projectId?: string;

  @IsUUID()
  @IsOptional()
  assignedTo?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  title: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsEnum(ActivityType)
  activityType: ActivityType;

  @ValidateIf((o: CreateActivityDto) => o.activityType === ActivityType.RECURRING)
  @ValidateNested()
  @Type(() => RecurrencePatternDto)
  @IsNotEmpty({ message: ACTIVITY_MESSAGES.RECURRENCE_PATTERN_REQUIRED })
  recurrencePattern?: RecurrencePatternDto;

  @ValidateIf((o: CreateActivityDto) => o.activityType === ActivityType.ONCE)
  @IsISO8601({ strict: true })
  @IsNotEmpty({ message: ACTIVITY_MESSAGES.DUE_DATE_REQUIRED })
  dueDate?: string;

  @IsInt()
  @Min(10)
  @Max(500)
  @IsOptional()
  xpReward: number = 50;
}

