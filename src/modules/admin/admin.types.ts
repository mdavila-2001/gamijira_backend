import { SystemRole } from '../../common/enums/system-role.enum.js';

export interface AdminUserItem {
  id: string;
  email: string;
  username: string;
  firstName: string;
  paternalSurname: string;
  systemRole: SystemRole;
  totalXp: number;
  currentLevel: number;
  currentStreak: number;
  isActive: boolean;
}

export interface AdminActivityItem {
  activityId: string;
  title: string;
  activityType: string;
  xpReward: number;
  projectId: string;
  projectName: string;
}
