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
  @IsUUID(undefined, { message: 'El identificador del proyecto es inválido.' })
  @IsOptional()
  projectId?: string;

  @IsUUID(undefined, { message: 'El usuario asignado es inválido.' })
  @IsOptional()
  assignedTo?: string | null;

  @IsString({ message: 'El título debe ser un texto válido.' })
  @IsNotEmpty({ message: 'El título es obligatorio.' })
  @MaxLength(200, { message: 'El título no puede superar los 200 caracteres.' })
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  title: string;

  @IsString({ message: 'La descripción debe ser un texto válido.' })
  @IsOptional()
  @MaxLength(2000, { message: 'La descripción no puede superar los 2000 caracteres.' })
  description?: string;

  @IsEnum(ActivityType, { message: 'El tipo de actividad no es válido.' })
  activityType: ActivityType;

  @ValidateIf((o: CreateActivityDto) => o.activityType === ActivityType.RECURRING)
  @ValidateNested()
  @Type(() => RecurrencePatternDto)
  @IsNotEmpty({ message: ACTIVITY_MESSAGES.RECURRENCE_PATTERN_REQUIRED })
  recurrencePattern?: RecurrencePatternDto;

  @ValidateIf((o: CreateActivityDto) => o.activityType === ActivityType.ONCE)
  @IsISO8601({ strict: true }, { message: ACTIVITY_MESSAGES.INVALID_DATE_FORMAT })
  @IsNotEmpty({ message: ACTIVITY_MESSAGES.DUE_DATE_REQUIRED })
  dueDate?: string;

  @IsInt({ message: 'La recompensa de XP debe ser un número entero.' })
  @Min(10, { message: 'La recompensa de XP debe ser al menos 10.' })
  @Max(500, { message: 'La recompensa de XP no puede superar 500.' })
  @IsOptional()
  xpReward?: number;
}

