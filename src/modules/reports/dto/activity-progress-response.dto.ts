import { ActivityType } from '../../../common/enums/activity-type.enum.js';

export class ActivityProgressDto {
  activityId: string;
  title: string;
  activityType: ActivityType;
  assignedToUsername: string | null;
  xpReward: number;
  scheduledCount: number;
  completedCount: number;
  inProgressCount: number;
  pendingCount: number;
  completionPercentage: number;
  totalXpEarned: number;
  lastCompletedAt: string | null;
}
