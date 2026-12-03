import type { EquippedItem } from '../../avatar/avatar.rules.js';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';

export interface RawProjectSummaryRow {
  totalActivities: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  restExcusedTasks: number;
  totalXpGenerated: number;
  activeMembersCount: number;
}

export interface RawTrendRow {
  date: string;
  completedCount: number;
  totalScheduledCount: number;
  xpEarned: number;
}

export interface RawMemberContributionRow {
  userId: string;
  username: string;
  fullName: string;
  assignedTasksCount: number;
  completedTasksCount: number;
  totalXpContributed: number;
  avatarConfig: unknown;
  equipped: EquippedItem[] | null;
}


export interface RawActivityProgressRow {
  activityId: string;
  title: string;
  activityType: ActivityType;
  assignedToUsername: string | null;
  xpReward: number;
  scheduledCount: number;
  completedCount: number;
  inProgressCount: number;
  pendingCount: number;
  totalXpEarned: number;
  lastCompletedAt: Date | string | null;
}
