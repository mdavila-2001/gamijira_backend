import type { AvatarLoadout } from '../../avatar/avatar.rules.js';
import { ProjectRole } from '../../../common/enums/project-role.enum.js';

export interface UserProjectSummary {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  isArchived: boolean;
  myRole: ProjectRole;
  createdAt: Date;
  membersCount: number;
  completedTasksCount?: number;
  totalTasksCount?: number;
}

export interface ProjectMemberUser {
  id: string;
  email: string;
  username: string;
  firstName: string;
  paternalSurname: string;
  avatarLoadout: AvatarLoadout;
}

export interface ProjectMemberResponse {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectRole;
  joinedAt: Date;
  user?: ProjectMemberUser;
}

export interface ProjectDetailResponse {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  members: ProjectMemberResponse[];
}

