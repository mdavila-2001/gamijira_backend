// Borra los datos creados por las pruebas end to end (frontend: yarn e2e).
// Solo toca usuarios con correo e2e_*@test.local, los proyectos de los que son
// dueños y lo que cuelga de ellos. Uso: node scripts/cleanup-e2e.mjs [--dry-run]
import pg from 'pg';

try {
  process.loadEnvFile?.();
} catch {
  // sin .env: se usan las variables del entorno
}

const dryRun = process.argv.includes('--dry-run');
const url = process.env.DATABASE_URL;
const useSsl = process.env.DB_SSL === 'true' || Boolean(url?.includes('sslmode=require'));
const ssl = useSsl ? { rejectUnauthorized: false } : false;
const client = new pg.Client(
  url
    ? { connectionString: url, ssl }
    : {
        host: process.env.DB_HOST ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 5432),
        user: process.env.DB_USER ?? 'postgres',
        password: process.env.DB_PASSWORD ?? 'postgres',
        database: process.env.DB_NAME ?? 'gamijira',
        ssl,
      },
);

const E2E_EMAIL = `e2e\_%@test.local`;

await client.connect();
try {
  await client.query('BEGIN');
  const users = (
    await client.query(`SELECT id FROM users WHERE email LIKE $1 ESCAPE '\'`, [E2E_EMAIL])
  ).rows.map((r) => r.id);
  const projects = (
    await client.query(`SELECT id FROM projects WHERE owner_id = ANY($1)`, [users])
  ).rows.map((r) => r.id);

  const steps = [
    ['logs', `DELETE FROM activity_logs WHERE activity_id IN (SELECT id FROM activities WHERE project_id = ANY($1::uuid[])) OR user_id = ANY($2::uuid[])`, [projects, users]],
    ['actividades', `DELETE FROM activities WHERE project_id = ANY($1::uuid[]) OR assigned_to = ANY($2::uuid[])`, [projects, users]],
    ['miembros', `DELETE FROM project_members WHERE project_id = ANY($1::uuid[]) OR user_id = ANY($2::uuid[])`, [projects, users]],
    ['proyectos', `DELETE FROM projects WHERE id = ANY($1::uuid[])`, [projects]],
    ['usuarios', `DELETE FROM users WHERE id = ANY($1::uuid[])`, [users]],
  ];
  const summary = {};
  for (const [name, sql, params] of steps) {
    summary[name] = (await client.query(sql, params)).rowCount;
  }
  await client.query(dryRun ? 'ROLLBACK' : 'COMMIT');
  console.log(dryRun ? 'DRY RUN (nada se borró). Se borrarían:' : 'Borrado:', summary);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
