import type { AvatarLoadout } from '../../avatar/avatar.rules.js';

export class MemberContributionDto {
  userId: string;
  username: string;
  fullName: string;
  assignedTasksCount: number;
  completedTasksCount: number;
  completionPercentage: number;
  totalXpContributed: number;
  avatarLoadout: AvatarLoadout;
}

