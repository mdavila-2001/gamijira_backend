export class ProjectSummaryResponseDto {
  projectId: string;
  totalActivities: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  completionPercentage: number;
  totalXpGenerated: number;
  activeMembersCount: number;
}

