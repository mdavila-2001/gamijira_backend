import { IsArray, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { RecurrenceFrequency } from '../../../common/enums/recurrence-frequency.enum.js';

export class RecurrencePatternDto {
  @IsEnum(RecurrenceFrequency, { message: 'La frecuencia de recurrencia no es válida.' })
  freq: RecurrenceFrequency;

  @IsOptional()
  @IsArray({ message: 'Los días de recurrencia deben ser una lista.' })
  @IsInt({ each: true, message: 'Cada día debe ser un número entero.' })
  @Min(1, { each: true, message: 'Cada día debe estar entre 1 y 7.' })
  @Max(7, { each: true, message: 'Cada día debe estar entre 1 y 7.' })
  days?: number[];
}

