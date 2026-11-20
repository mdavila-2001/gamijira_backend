import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateProjectDto {
  @IsOptional()
  @IsString({ message: 'El nombre del proyecto debe ser un texto válido.' })
  @MaxLength(150, { message: 'El nombre del proyecto no puede superar los 150 caracteres.' })
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  name?: string;

  @IsOptional()
  @IsString({ message: 'La descripción debe ser un texto válido.' })
  @MaxLength(1000, { message: 'La descripción no puede superar los 1000 caracteres.' })
  description?: string;

  @IsOptional()
  @IsBoolean({ message: 'El estado de archivado debe ser booleano.' })
  isArchived?: boolean;
}

