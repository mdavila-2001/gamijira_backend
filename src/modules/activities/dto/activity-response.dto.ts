import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { LogStatus } from '../../../common/enums/log-status.enum.js';
import { RecurrencePatternDto } from './recurrence-pattern.dto.js';

export interface TodayActivityItem {
  activityId: string;
  projectId?: string;
  title: string;
  description: string | null;
  activityType: ActivityType;
  recurrencePattern: RecurrencePatternDto | null;
  dueDate?: string | null;
  xpReward: number;
  assignedTo: string | null;
  assignedUsername: string | null;
  logId: string;
  executionDate: string;
  status: LogStatus;
  xpEarned: number;
  completedAt: Date | null;
}


export interface ProjectActivityItem {
  activityId: string;
  title: string;
  description: string | null;
  activityType: ActivityType;
  recurrencePattern: { freq: string; days?: number[] } | null;
  dueDate: string | null;
  xpReward: number;
  assignedTo: string | null;
  assignedUsername: string | null;
  createdAt: Date;
}
