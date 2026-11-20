import { IsISO8601, IsNotEmpty } from 'class-validator';

export class DateRangeQueryDto {
  @IsISO8601({ strict: true }, { message: 'La fecha de inicio debe tener formato ISO 8601 válido.' })
  @IsNotEmpty({ message: 'La fecha de inicio es obligatoria.' })
  from: string;

  @IsISO8601({ strict: true }, { message: 'La fecha de fin debe tener formato ISO 8601 válido.' })
  @IsNotEmpty({ message: 'La fecha de fin es obligatoria.' })
  to: string;
}

