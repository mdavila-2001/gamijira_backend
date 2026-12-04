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
  ValidateNested,
} from 'class-validator';
import { ACTIVITY_MESSAGES } from '../../../common/constants/activity-messages.constant.js';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { RecurrencePatternDto } from './recurrence-pattern.dto.js';

export class UpdateActivityDto {
  @IsOptional()
  @IsString({ message: 'El título debe ser un texto válido.' })
  @IsNotEmpty({ message: 'El título es obligatorio.' })
  @MaxLength(200, { message: 'El título no puede superar los 200 caracteres.' })
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  title?: string;

  @IsOptional()
  @IsString({ message: 'La descripción debe ser un texto válido.' })
  @MaxLength(2000, { message: 'La descripción no puede superar los 2000 caracteres.' })
  description?: string | null;

  @IsOptional()
  @IsEnum(ActivityType, { message: 'El tipo de actividad no es válido.' })
  activityType?: ActivityType;

  @IsOptional()
  @ValidateNested()
  @Type(() => RecurrencePatternDto)
  recurrencePattern?: RecurrencePatternDto | null;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: ACTIVITY_MESSAGES.INVALID_DATE_FORMAT })
  dueDate?: string | null;

  @IsOptional()
  @IsUUID(undefined, { message: 'El usuario asignado es inválido.' })
  assignedTo?: string | null;

  @IsOptional()
  @IsInt({ message: 'La recompensa de XP debe ser un número entero.' })
  @Min(10, { message: 'La recompensa de XP debe ser al menos 10.' })
  @Max(500, { message: 'La recompensa de XP no puede superar 500.' })
  xpReward?: number;
}
