import { IsISO8601, IsOptional } from 'class-validator';

export class CompleteActivityDto {
  @IsISO8601({ strict: true })
  @IsOptional()
  executionDate?: string;
}

