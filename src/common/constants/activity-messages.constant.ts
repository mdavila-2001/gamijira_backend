export const ACTIVITY_MESSAGES = {
  ASSIGNED_USER_NOT_MEMBER: 'El usuario asignado no es miembro de este proyecto.',
  RECURRENCE_PATTERN_REQUIRED:
    'El patrón de recurrencia es obligatorio para actividades recurrentes.',
  WEEKLY_DAYS_REQUIRED:
    'Debes seleccionar al menos un día de la semana (1-7) para la recurrencia semanal.',
  DUE_DATE_REQUIRED: 'La fecha límite es obligatoria para actividades únicas.',
  ACTIVITY_NOT_FOUND: 'Actividad no encontrada.',
  XP_REWARD_ADMIN_ONLY:
    'Solo un administrador del sistema puede definir la recompensa de XP de una actividad.',
  INVALID_DATE_FORMAT: 'La fecha debe tener un formato ISO 8601 válido.',
} as const;

