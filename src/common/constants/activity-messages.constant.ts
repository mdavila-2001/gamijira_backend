export const ACTIVITY_MESSAGES = {
  ASSIGNED_USER_NOT_MEMBER: 'Assigned user is not a member of this project',
  RECURRENCE_PATTERN_REQUIRED: 'recurrencePattern is mandatory when activityType is RECURRING',
  WEEKLY_DAYS_REQUIRED:
    'recurrencePattern.days must contain at least one day (1-7) when freq is WEEKLY',
  DUE_DATE_REQUIRED: 'dueDate is mandatory when activityType is ONCE',
  ACTIVITY_NOT_FOUND: 'Activity not found',
  XP_REWARD_ADMIN_ONLY: 'Only a system administrator can set the XP reward of an activity',
  INVALID_DATE_FORMAT: 'Date must be a valid ISO 8601 string',
} as const;

