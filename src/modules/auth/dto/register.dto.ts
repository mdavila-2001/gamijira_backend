import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsEmail({}, { message: 'Ingresa un correo electrónico válido.' })
  @IsNotEmpty({ message: 'El correo electrónico es obligatorio.' })
  @Transform(({ value }: { value: unknown }): unknown =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email: string;

  @IsString({ message: 'El nombre de usuario debe ser un texto válido.' })
  @MinLength(3, { message: 'El nombre de usuario debe tener al menos 3 caracteres.' })
  @MaxLength(50, { message: 'El nombre de usuario no puede superar los 50 caracteres.' })
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message:
      'El nombre de usuario solo puede contener letras, números, guiones y guiones bajos.',
  })
  username: string;

  @IsString({ message: 'La contraseña debe ser un texto válido.' })
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  @MaxLength(64, { message: 'La contraseña no puede superar los 64 caracteres.' })
  password: string;

  @IsString({ message: 'El primer nombre debe ser un texto válido.' })
  @IsNotEmpty({ message: 'El primer nombre es obligatorio.' })
  @MaxLength(100, { message: 'El primer nombre no puede superar los 100 caracteres.' })
  firstName: string;

  @IsOptional()
  @IsString({ message: 'El segundo nombre debe ser un texto válido.' })
  @MaxLength(100, { message: 'El segundo nombre no puede superar los 100 caracteres.' })
  middleName?: string;

  @IsString({ message: 'El apellido paterno debe ser un texto válido.' })
  @IsNotEmpty({ message: 'El apellido paterno es obligatorio.' })
  @MaxLength(100, { message: 'El apellido paterno no puede superar los 100 caracteres.' })
  paternalSurname: string;

  @IsOptional()
  @IsString({ message: 'El apellido materno debe ser un texto válido.' })
  @MaxLength(100, { message: 'El apellido materno no puede superar los 100 caracteres.' })
  maternalSurname?: string;
}

