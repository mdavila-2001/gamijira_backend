import { LogStatus } from '../../../common/enums/log-status.enum.js';

export interface ActivityStatusResponseDto {
  logId: string;
  activityId: string;
  status: LogStatus;
  executionDate: string;
}
