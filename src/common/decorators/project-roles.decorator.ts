import { CustomDecorator, SetMetadata } from '@nestjs/common';
import { PROJECT_ROLES_KEY } from '../constants/project-messages.constant.js';
import { ProjectRole } from '../enums/project-role.enum.js';

export const ProjectRoles = (...roles: ProjectRole[]): CustomDecorator =>
  SetMetadata(PROJECT_ROLES_KEY, roles);

