export class TrendDataPointDto {
  date: string;
  completedCount: number;
  totalScheduledCount: number;
  xpEarned: number;
}

export class ProjectTrendsResponseDto {
  projectId: string;
  from: string;
  to: string;
  totalDataPoints: number;
  series: TrendDataPointDto[];
}

