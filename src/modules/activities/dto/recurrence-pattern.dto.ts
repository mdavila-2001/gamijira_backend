import { IsArray, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { RecurrenceFrequency } from '../../../common/enums/recurrence-frequency.enum.js';

export class RecurrencePatternDto {
  @IsEnum(RecurrenceFrequency)
  freq: RecurrenceFrequency;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  days?: number[];
}

