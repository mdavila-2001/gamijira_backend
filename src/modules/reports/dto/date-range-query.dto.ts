import { IsISO8601, IsNotEmpty } from 'class-validator';

export class DateRangeQueryDto {
  @IsISO8601({ strict: true })
  @IsNotEmpty()
  from: string;

  @IsISO8601({ strict: true })
  @IsNotEmpty()
  to: string;
}

