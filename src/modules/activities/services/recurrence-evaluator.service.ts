import { Injectable } from '@nestjs/common';
import { ActivityType } from '../../../common/enums/activity-type.enum.js';
import { RecurrenceFrequency } from '../../../common/enums/recurrence-frequency.enum.js';
import { RecurrencePatternDto } from '../dto/recurrence-pattern.dto.js';
import { Activity } from '../entities/activity.entity.js';

@Injectable()
export class RecurrenceEvaluatorService {
  /**
   * Determina si una actividad debe ejecutarse en una fecha determinada.
   * @param activity Entidad de actividad evaluada.
   * @param targetDate Fecha objetivo normalizada (YYYY-MM-DD).
   */
  public shouldExecuteOnDate(activity: Activity, targetDate: string): boolean {
    if (!activity.isActive) {
      return false;
    }

    if (activity.activityType === ActivityType.ONCE) {
      return activity.dueDate === targetDate;
    }

    if (activity.activityType === ActivityType.RECURRING) {
      if (!activity.recurrencePattern) {
        return false;
      }
      return this.matchesPattern(activity.recurrencePattern, targetDate);
    }

    return false;
  }

  private matchesPattern(pattern: RecurrencePatternDto, targetDateStr: string): boolean {
    const date = new Date(`${targetDateStr}T00:00:00Z`);
    const dayOfWeek = date.getUTCDay();
    const isoDayOfWeek = dayOfWeek === 0 ? 7 : dayOfWeek;

    switch (pattern.freq) {
      case RecurrenceFrequency.DAILY:
        return true;

      case RecurrenceFrequency.WEEKDAYS:
        return isoDayOfWeek >= 1 && isoDayOfWeek <= 5;

      case RecurrenceFrequency.WEEKLY:
        if (!pattern.days || pattern.days.length === 0) {
          return false;
        }
        return pattern.days.includes(isoDayOfWeek);

      default:
        return false;
    }
  }
}

