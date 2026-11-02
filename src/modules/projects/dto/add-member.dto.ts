import { IsEnum, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ProjectRole } from '../../../common/enums/project-role.enum.js';

export class AddMemberDto {
  @IsUUID()
  @IsNotEmpty()
  userId: string;

  @IsOptional()
  @IsEnum(ProjectRole)
  role?: ProjectRole;
}

