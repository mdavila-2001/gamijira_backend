export interface RawProjectSummaryRow {
  totalActivities: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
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
}

