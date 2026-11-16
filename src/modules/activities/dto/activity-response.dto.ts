import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { LogStatus } from '../../../common/enums/log-status.enum.js';

export interface TodayActivityItem {
  activityId: string;
  projectId?: string;
  title: string;
  description: string | null;
  activityType: ActivityType;
  xpReward: number;
  assignedTo: string | null;
  assignedUsername: string | null;
  logId: string;
  executionDate: string;
  status: LogStatus;
  xpEarned: number;
  completedAt: Date | null;
}

