import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  NotEquals,
} from 'class-validator';
import { SystemRole } from '../../../common/enums/system-role.enum.js';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class AdjustXpDto {
  @IsInt()
  @Min(-10000)
  @Max(10000)
  @NotEquals(0)
  delta: number;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  @Transform(trim)
  reason: string;
}

export class UpdateSystemRoleDto {
  @IsEnum(SystemRole)
  systemRole: SystemRole;
}

export class UpdateActivityXpDto {
  @IsInt()
  @Min(10)
  @Max(500)
  xpReward: number;
}

export class UpdateGamificationSettingsDto {
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(0.5)
  streakBonusPerDay: number;

  @IsInt()
  @Min(1)
  @Max(60)
  maxStreakDays: number;

  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.01)
  @Max(1)
  levelFactor: number;
}

export class AdminSearchQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  search?: string;
}
