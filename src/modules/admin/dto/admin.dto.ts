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
  @IsInt({ message: 'El ajuste de XP debe ser un número entero.' })
  @Min(-10000, { message: 'El ajuste de XP no puede ser menor a -10000.' })
  @Max(10000, { message: 'El ajuste de XP no puede superar 10000.' })
  @NotEquals(0, { message: 'El ajuste de XP no puede ser cero.' })
  delta: number;

  @IsString({ message: 'El motivo debe ser un texto válido.' })
  @MinLength(3, { message: 'El motivo debe tener al menos 3 caracteres.' })
  @MaxLength(200, { message: 'El motivo no puede superar los 200 caracteres.' })
  @Transform(trim)
  reason: string;
}

export class UpdateSystemRoleDto {
  @IsEnum(SystemRole, { message: 'El rol del sistema no es válido.' })
  systemRole: SystemRole;
}

export class UpdateActivityXpDto {
  @IsInt({ message: 'La recompensa de XP debe ser un número entero.' })
  @Min(10, { message: 'La recompensa de XP debe ser al menos 10.' })
  @Max(500, { message: 'La recompensa de XP no puede superar 500.' })
  xpReward: number;
}

export class UpdateGamificationSettingsDto {
  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'El bono por día de racha debe ser un número válido.' })
  @Min(0, { message: 'El bono por día de racha no puede ser negativo.' })
  @Max(0.5, { message: 'El bono por día de racha no puede superar 0.5.' })
  streakBonusPerDay: number;

  @IsInt({ message: 'Los días máximos de racha deben ser un número entero.' })
  @Min(1, { message: 'Los días máximos de racha deben ser al menos 1.' })
  @Max(60, { message: 'Los días máximos de racha no pueden superar 60.' })
  maxStreakDays: number;

  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'El factor de nivel debe ser un número válido.' })
  @Min(0.01, { message: 'El factor de nivel debe ser al menos 0.01.' })
  @Max(1, { message: 'El factor de nivel no puede superar 1.' })
  levelFactor: number;

  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'Las monedas por XP deben ser un número válido.' })
  @Min(0, { message: 'Las monedas por XP no pueden ser negativas.' })
  @Max(5, { message: 'Las monedas por XP no pueden superar 5.' })
  coinRate: number;

  @IsInt({ message: 'El tope diario de monedas debe ser un número entero.' })
  @Min(0, { message: 'El tope diario de monedas no puede ser negativo.' })
  @Max(10000, { message: 'El tope diario de monedas no puede superar 10000.' })
  dailyCoinCap: number;

  @IsInt({ message: 'La edad mínima de una tarea debe ser un número entero de minutos.' })
  @Min(0, { message: 'La edad mínima de una tarea no puede ser negativa.' })
  @Max(1440, { message: 'La edad mínima de una tarea no puede superar 1440 minutos.' })
  minTaskAgeMinutes: number;

  @IsInt({ message: 'La recompensa del Boss debe ser un número entero.' })
  @Min(0, { message: 'La recompensa del Boss no puede ser negativa.' })
  @Max(5000, { message: 'La recompensa del Boss no puede superar 5000.' })
  bossReward: number;
}

export class AdminSearchQueryDto {
  @IsOptional()
  @IsString({ message: 'El término de búsqueda debe ser un texto válido.' })
  @MaxLength(100, { message: 'El término de búsqueda no puede superar los 100 caracteres.' })
  @Transform(trim)
  search?: string;
}
