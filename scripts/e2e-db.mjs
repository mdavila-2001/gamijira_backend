/**
 * Preparación de estado para las pruebas E2E: atajos que la interfaz no ofrece a propósito
 * (dar monedas, subir de nivel, envejecer tareas, programar un descanso en el pasado).
 * Solo actúa sobre usuarios e2e_*@test.local; cualquier otro correo se rechaza.
 *
 * Uso: node scripts/e2e-db.mjs <comando> <correo> [argumentos]
 *   fund <correo> <monedas>      suma monedas con su movimiento en el libro (ADMIN_ADJUST)
 *   level <correo> <nivel>       fija el nivel
 *   give <correo> <código> [n]   agrega n unidades de un artículo de la tienda (por defecto 1)
 *   age <correo>                 hace "viejas" (30 min) las actividades de sus proyectos
 *   rest <correo> <AAAA-MM-DD>   registra un día de descanso (historial)
 *   pastlog <correo> <fecha>     crea un registro PENDING en esa fecha para su actividad más reciente
 *   state <correo>               imprime saldo, suma del libro, nivel, racha y XP como JSON
 */
import pg from 'pg';

try {
  process.loadEnvFile?.();
} catch {
  /* sin .env: se usan las variables del entorno */
}

const [command, email, ...args] = process.argv.slice(2);
if (!command || !email || !/^e2e_.*@test\.local$/.test(email)) {
  console.error('Uso: node scripts/e2e-db.mjs <comando> <correo e2e_*@test.local> [argumentos]');
  process.exit(2);
}

const url = process.env.DATABASE_URL;
const client = new pg.Client(
  url
    ? { connectionString: url, ssl: url.includes('sslmode=require') ? { rejectUnauthorized: false } : false }
    : {
        host: process.env.DB_HOST ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 5432),
        user: process.env.DB_USER ?? 'postgres',
        password: process.env.DB_PASSWORD ?? 'postgres',
        database: process.env.DB_NAME ?? 'gamijira',
      },
);

await client.connect();
try {
  await client.query('BEGIN');
  const user = (await client.query(`SELECT id FROM users WHERE email = $1`, [email])).rows[0];
  if (!user) throw new Error(`No existe el usuario ${email}`);

  let out = { ok: true };
  if (command === 'fund') {
    const amount = Number(args[0]);
    if (!Number.isInteger(amount) || amount <= 0) throw new Error('monedas debe ser un entero positivo');
    const { rows } = await client.query(
      `UPDATE users SET coin_balance = coin_balance + $2 WHERE id = $1 RETURNING coin_balance`,
      [user.id, amount],
    );
    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, balance_after) VALUES ($1, $2, 'ADMIN_ADJUST', $3)`,
      [user.id, amount, rows[0].coin_balance],
    );
    out = { coinBalance: rows[0].coin_balance };
  } else if (command === 'level') {
    await client.query(`UPDATE users SET current_level = $2 WHERE id = $1`, [user.id, Number(args[0])]);
  } else if (command === 'give') {
    const qty = Number(args[1] ?? 1);
    const item = (await client.query(`SELECT id FROM shop_items WHERE code = $1`, [args[0]])).rows[0];
    if (!item) throw new Error(`No existe el artículo ${args[0]}`);
    await client.query(
      `INSERT INTO user_inventory (user_id, item_id, quantity) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = user_inventory.quantity + EXCLUDED.quantity`,
      [user.id, item.id, qty],
    );
  } else if (command === 'age') {
    const res = await client.query(
      `UPDATE activities SET created_at = now() - interval '30 minutes'
       WHERE project_id IN (SELECT project_id FROM project_members WHERE user_id = $1)`,
      [user.id],
    );
    out = { aged: res.rowCount };
  } else if (command === 'rest') {
    await client.query(`INSERT INTO user_rest_days (user_id, rest_date) VALUES ($1, $2::date) ON CONFLICT DO NOTHING`, [user.id, args[0]]);
  } else if (command === 'pastlog') {
    await client.query(
      `INSERT INTO activity_logs (activity_id, user_id, execution_date, status, xp_earned)
       SELECT a.id, $1, $2::date, 'PENDING', 0 FROM activities a
       WHERE a.project_id IN (SELECT project_id FROM project_members WHERE user_id = $1)
       ORDER BY a.created_at DESC LIMIT 1
       ON CONFLICT DO NOTHING`,
      [user.id, args[0]],
    );
  } else if (command === 'state') {
    const row = (
      await client.query(
        `SELECT u.coin_balance AS "coinBalance", u.current_level AS "level", u.current_streak AS "streak", u.total_xp AS "xp",
                COALESCE((SELECT SUM(amount) FROM coin_transactions WHERE user_id = u.id), 0)::int AS "ledgerSum"
         FROM users u WHERE u.id = $1`,
        [user.id],
      )
    ).rows[0];
    out = row;
  } else {
    throw new Error(`Comando desconocido: ${command}`);
  }
  await client.query('COMMIT');
  console.log(JSON.stringify(out));
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
