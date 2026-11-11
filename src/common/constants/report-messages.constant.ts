export const REPORT_MESSAGES = {
  INVALID_DATE_RANGE: 'Query parameter "from" must be earlier than or equal to "to"',
  RANGE_EXCEEDS_MAX_DAYS: 'Requested date range cannot exceed 90 days',
  PROJECT_NOT_FOUND: 'Project not found',
} as const;

