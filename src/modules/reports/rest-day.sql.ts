/**
 * Regla única de "excusada por descanso": el log no se completó y su responsable tenía descanso ese día.
 * Se espera que la consulta defina los alias `l` (activity_logs) y `a` (activities).
 */
export const EXCUSED_BY_REST_SQL = `(l.status <> 'COMPLETED' AND EXISTS (
  SELECT 1 FROM user_rest_days r
  WHERE r.user_id = COALESCE(l.user_id, a.assigned_to) AND r.rest_date = l.execution_date
))`;
