import { IsEnum, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ProjectRole } from '../../../common/enums/project-role.enum.js';

export class AddMemberDto {
  @IsUUID(undefined, { message: 'El identificador del usuario es inválido.' })
  @IsNotEmpty({ message: 'Debes seleccionar un usuario.' })
  userId: string;

  @IsOptional()
  @IsEnum(ProjectRole, { message: 'El rol de proyecto seleccionado no es válido.' })
  role?: ProjectRole;
}

