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

export interface AdminStatsTopUser {
  id: string;
  username: string;
  firstName: string;
  paternalSurname: string;
  totalXp: number;
  currentLevel: number;
  currentStreak: number;
}

export interface AdminStatsProjectSummary {
  id: string;
  name: string;
  totalActivities: number;
  completedLogs: number;
}

export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  superAdmins: number;
  totalProjects: number;
  activeProjects: number;
  totalActivities: number;
  onceActivities: number;
  recurringActivities: number;
  totalCompletions: number;
  completionsLast7Days: number;
  totalXpAwarded: number;
  averageLevel: number;
  maxStreak: number;
  topUsers: AdminStatsTopUser[];
  topProjects: AdminStatsProjectSummary[];
}
