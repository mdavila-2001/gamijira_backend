import pg from 'pg';

/**
 * Carga proyectos con 14 días de historial para usuarios REALES ya registrados (por defecto mdavila2001 y jperez),
 * más tres compañeros ficticios `equipo.*@gamijira.demo`. No toca los proyectos que esos usuarios ya tenían:
 * el XP y las monedas nuevas se SUMAN a lo que cada uno tenía, con las reglas guardadas en `gamification_settings`.
 *
 *   node scripts/seed-team.mjs                 carga (o recarga: primero quita lo cargado antes)
 *   node scripts/seed-team.mjs --dry-run       hace todo en una transacción, muestra el resultado y la revierte
 *   node scripts/seed-team.mjs --remove       quita lo cargado y descuenta el XP y las monedas que agregó
 *   node scripts/seed-team.mjs --users=a,b     usa otros dos usuarios reales (dueño principal, segundo dueño)
 */

try {
  process.loadEnvFile?.();
} catch {
}

const PASSWORD = 'Demo1234!';
const TEAM_EMAIL_LIKE = 'equipo.%@gamijira.demo';
const HISTORY_DAYS = 14;

if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
  console.error('NODE_ENV=production: no se cargan datos de equipo (usa --force si es a propósito).');
  process.exit(1);
}

const usersArg = process.argv.find((a) => a.startsWith('--users='));
const [MAIN, SECOND] = usersArg ? usersArg.slice('--users='.length).split(',') : ['mdavila2001', 'jperez'];
if (!MAIN || !SECOND) {
  console.error('Uso: --users=usuario_principal,segundo_usuario');
  process.exit(1);
}

const url = process.env.DATABASE_URL;
const useSsl = process.env.DB_SSL === 'true' || Boolean(url?.includes('sslmode=require'));
const client = new pg.Client(
  url
    ? { connectionString: url, ssl: useSsl ? { rejectUnauthorized: false } : false }
    : {
        host: process.env.DB_HOST ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 5432),
        user: process.env.DB_USER ?? 'postgres',
        password: process.env.DB_PASSWORD ?? 'postgres',
        database: process.env.DB_NAME ?? 'gamijira',
        ssl: useSsl ? { rejectUnauthorized: false } : false,
      },
);

const iso = (d) => d.toISOString().split('T')[0];
const today = iso(new Date());
const addDays = (isoDate, n) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
const isoDow = (isoDate) => new Date(`${isoDate}T00:00:00Z`).getUTCDay() || 7;
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86_400_000);

let seed = 20261204;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Compañeros ficticios. Las claves `main` y `second` son los dos usuarios reales. */
const TEAM = [
  { key: 'lucia', first: 'Lucía', last: 'Vargas', reliability: 0.9, avatar: { skinTone: 's1', hairStyle: 'h2', hairColor: 'c2', accentKey: 'success' } },
  { key: 'mateo', first: 'Mateo', last: 'Flores', reliability: 0.72, avatar: { skinTone: 's3', hairStyle: 'h3', hairColor: 'c1', accentKey: 'cyber' } },
  { key: 'sofia', first: 'Sofía', last: 'Gutiérrez', reliability: 0.6, avatar: { skinTone: 's4', hairStyle: 'h2', hairColor: 'c1', accentKey: 'gold' } },
];
const RELIABILITY = { main: 0.85, second: 0.75, ...Object.fromEntries(TEAM.map((t) => [t.key, t.reliability])) };

const PROJECTS = [
  {
    name: 'App de tutorías NUR',
    description: 'Aplicación para conectar estudiantes con tutores de la universidad.',
    owner: 'main',
    members: [['second', 'MEMBER'], ['lucia', 'MEMBER'], ['mateo', 'MEMBER'], ['sofia', 'VIEWER']],
    activities: [
      { title: 'Daily stand-up del equipo', type: 'RECURRING', pattern: { freq: 'WEEKDAYS' }, assignee: null, xp: 30 },
      { title: 'Revisar pull requests', type: 'RECURRING', pattern: { freq: 'WEEKDAYS' }, assignee: 'main', xp: 40 },
      { title: 'Escribir pruebas unitarias', type: 'RECURRING', pattern: { freq: 'WEEKLY', days: [2, 4] }, assignee: 'second', xp: 60 },
      { title: 'Configurar la base de datos', type: 'ONCE', dueOffset: -11, assignee: 'mateo', xp: 90 },
      { title: 'Diseñar pantallas en Figma', type: 'ONCE', dueOffset: -8, assignee: 'lucia', xp: 80 },
      { title: 'Integrar login con correo', type: 'ONCE', dueOffset: -3, assignee: 'main', xp: 100 },
      { title: 'Demo con el docente', type: 'ONCE', dueOffset: 4, assignee: null, xp: 120 },
    ],
  },
  {
    name: 'Estudio para finales',
    description: 'Plan de estudio para cerrar el semestre.',
    owner: 'main',
    members: [['lucia', 'MEMBER']],
    activities: [
      { title: 'Repasar 1 hora de Cálculo', type: 'RECURRING', pattern: { freq: 'DAILY' }, assignee: 'main', xp: 50 },
      { title: 'Resolver una guía de ejercicios', type: 'RECURRING', pattern: { freq: 'WEEKLY', days: [1, 3, 5] }, assignee: null, xp: 40 },
      { title: 'Entregar resumen de Base de Datos II', type: 'ONCE', dueOffset: -2, assignee: 'main', xp: 70 },
    ],
  },
  {
    name: 'Torneo de programación',
    description: 'Organizar el torneo interno de programación competitiva.',
    owner: 'second',
    members: [['main', 'MEMBER'], ['mateo', 'MEMBER'], ['sofia', 'MEMBER']],
    activities: [
      { title: 'Resolver 2 problemas de práctica', type: 'RECURRING', pattern: { freq: 'DAILY' }, assignee: null, xp: 40 },
      { title: 'Difundir el torneo en redes', type: 'RECURRING', pattern: { freq: 'WEEKLY', days: [1, 4] }, assignee: 'sofia', xp: 30 },
      { title: 'Preparar el banco de problemas', type: 'ONCE', dueOffset: -6, assignee: 'second', xp: 90 },
      { title: 'Reservar el laboratorio', type: 'ONCE', dueOffset: -1, assignee: 'mateo', xp: 50 },
      { title: 'Ensayo del juez en línea', type: 'ONCE', dueOffset: 2, assignee: 'main', xp: 80 },
    ],
  },
  {
    name: 'Club de lectura',
    description: 'Un libro al mes y una reseña cada semana.',
    owner: 'second',
    members: [['lucia', 'MEMBER'], ['main', 'VIEWER']],
    activities: [
      { title: 'Leer 20 páginas', type: 'RECURRING', pattern: { freq: 'DAILY' }, assignee: null, xp: 30 },
      { title: 'Escribir la reseña semanal', type: 'RECURRING', pattern: { freq: 'WEEKLY', days: [7] }, assignee: 'second', xp: 60 },
    ],
  },
];
const PROJECT_NAMES = PROJECTS.map((p) => p.name);

const appliesOn = (a, day) => {
  if (a.type === 'ONCE') return day === a.dueDate;
  const { freq, days } = a.pattern;
  if (freq === 'DAILY') return true;
  if (freq === 'WEEKDAYS') return isoDow(day) <= 5;
  return Boolean(days?.includes(isoDow(day)));
};

/** Hora de cierre: días pasados a las 17:00 UTC; hoy, hace dos horas (nunca en el futuro ni antes de las 00:01). */
const completedAtFor = (day) =>
  day === today ? new Date(Math.max(Date.parse(`${today}T00:01:00Z`), Date.now() - 2 * 3_600_000)).toISOString() : `${day}T17:00:00Z`;
const touchedAtFor = (day) =>
  day === today ? new Date(Math.max(Date.parse(`${today}T00:01:00Z`), Date.now() - 3 * 3_600_000)).toISOString() : `${day}T15:00:00Z`;

const levelFor = (xp, factor) => (xp <= 0 ? 1 : Math.floor(factor * Math.sqrt(xp)) + 1);

/** Racha al final de una lista de días completados (mismo criterio que el backend: mismo día mantiene, día siguiente suma). */
const streakOf = (days) => {
  const sorted = [...new Set(days)].sort();
  let streak = 0;
  for (let i = 0; i < sorted.length; i++) streak = i > 0 && daysBetween(sorted[i - 1], sorted[i]) === 1 ? streak + 1 : 1;
  return { streak, last: sorted.at(-1) ?? null };
};

/** Saldo corriente del libro de monedas en orden cronológico, conservando cualquier diferencia previa con `coin_balance`. */
async function rebuildLedger(userId, offset) {
  await client.query(
    `WITH r AS (SELECT id, $2::int + sum(amount) OVER (ORDER BY created_at, id) AS bal FROM coin_transactions WHERE user_id = $1)
     UPDATE coin_transactions t SET balance_after = r.bal FROM r WHERE t.id = r.id`,
    [userId, offset],
  );
  await client.query(
    `UPDATE users SET coin_balance = $2::int + (SELECT coalesce(sum(amount), 0) FROM coin_transactions WHERE user_id = $1) WHERE id = $1`,
    [userId, offset],
  );
}

/** Diferencia entre `coin_balance` y la suma del libro (0 si cuadra); se conserva al reconstruir. */
const ledgerOffset = async (userId) =>
  Number((await client.query(
    `SELECT u.coin_balance - coalesce((SELECT sum(amount) FROM coin_transactions WHERE user_id = u.id), 0) AS d FROM users u WHERE u.id = $1`,
    [userId],
  )).rows[0].d);

/** Racha, último día y nivel a partir de lo completado que queda en la base. */
async function refreshStreakAndLevel(userId, levelFactor) {
  const days = (await client.query(
    `SELECT DISTINCT execution_date::text AS d FROM activity_logs WHERE user_id = $1 AND status = 'COMPLETED'`,
    [userId],
  )).rows.map((r) => r.d);
  const { streak, last } = streakOf(days);
  await client.query(
    `UPDATE users SET current_streak = $2, last_completed_date = $3, current_level = CASE WHEN total_xp <= 0 THEN 1 ELSE floor($4::numeric * sqrt(total_xp))::int + 1 END WHERE id = $1`,
    [userId, streak, last, levelFactor],
  );
}

/** Quita lo cargado antes: descuenta del usuario real el XP y las monedas de esos registros, y borra proyectos y compañeros. */
async function removeSeeded(real, levelFactor) {
  const projectIds = (await client.query(
    `SELECT id FROM projects WHERE owner_id = ANY($1) AND name = ANY($2)`,
    [Object.values(real), PROJECT_NAMES],
  )).rows.map((r) => r.id);

  for (const userId of Object.values(real)) {
    const logs = (await client.query(
      `SELECT l.id, l.xp_earned FROM activity_logs l JOIN activities a ON a.id = l.activity_id
       WHERE a.project_id = ANY($1) AND l.user_id = $2 AND l.status = 'COMPLETED'`,
      [projectIds, userId],
    )).rows;
    if (logs.length === 0) continue;
    const offset = await ledgerOffset(userId);
    await client.query(
      `DELETE FROM coin_transactions WHERE user_id = $1 AND type = 'EARN_TASK' AND reference_id = ANY($2)`,
      [userId, logs.map((l) => l.id)],
    );
    const xp = logs.reduce((s, l) => s + l.xp_earned, 0);
    await client.query(`UPDATE users SET total_xp = GREATEST(0, total_xp - $2) WHERE id = $1`, [userId, xp]);
    await client.query(`DELETE FROM activity_logs WHERE id = ANY($1)`, [logs.map((l) => l.id)]);
    await rebuildLedger(userId, offset);
    await refreshStreakAndLevel(userId, levelFactor);
  }

  await client.query(`DELETE FROM projects WHERE id = ANY($1)`, [projectIds]);
  const team = await client.query(`DELETE FROM users WHERE email LIKE $1`, [TEAM_EMAIL_LIKE]);
  return { projects: projectIds.length, team: team.rowCount ?? 0 };
}

async function seedTeam(real, settings) {
  const ids = { ...real };
  for (const t of TEAM) {
    const { rows } = await client.query(
      `INSERT INTO users (email, username, password_hash, first_name, paternal_surname, avatar_config)
       VALUES ($1, $2, crypt($3, gen_salt('bf', 10)), $4, $5, $6::jsonb) RETURNING id`,
      [`equipo.${t.key}@gamijira.demo`, `equipo_${t.key}`, PASSWORD, t.first, t.last, JSON.stringify(t.avatar)],
    );
    ids[t.key] = rows[0].id;
  }

  const logs = [];
  const createdDay = addDays(today, -HISTORY_DAYS);
  for (const p of PROJECTS) {
    const projectId = (await client.query(
      `INSERT INTO projects (name, description, owner_id, created_at) VALUES ($1, $2, $3, $4::date + time '08:00') RETURNING id`,
      [p.name, p.description, ids[p.owner], createdDay],
    )).rows[0].id;
    await client.query(`INSERT INTO project_members (project_id, user_id, role, joined_at) VALUES ($1, $2, 'OWNER', $3::date + time '08:00')`, [projectId, ids[p.owner], createdDay]);
    for (const [key, role] of p.members) {
      await client.query(`INSERT INTO project_members (project_id, user_id, role, joined_at) VALUES ($1, $2, $3, $4::date + time '08:05')`, [projectId, ids[key], role, createdDay]);
    }

    const doers = [p.owner, ...p.members.filter(([, r]) => r !== 'VIEWER').map(([k]) => k)];
    for (const a of p.activities) {
      a.dueDate = a.type === 'ONCE' ? addDays(today, a.dueOffset) : null;
      const created = a.type === 'ONCE' ? (a.dueOffset > 0 ? addDays(today, -2) : addDays(a.dueDate, -3)) : createdDay;
      const activityId = (await client.query(
        `INSERT INTO activities (project_id, assigned_to, title, activity_type, recurrence_pattern, xp_reward, due_date, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date + time '08:00') RETURNING id`,
        [projectId, a.assignee ? ids[a.assignee] : null, a.title, a.type, a.pattern ? JSON.stringify(a.pattern) : null, a.xp, a.dueDate, created],
      )).rows[0].id;

      for (let day = created; day <= today; day = addDays(day, 1)) {
        if (!appliesOn(a, day)) continue;
        const actor = a.assignee ?? doers[Math.floor(random() * doers.length)];
        let status;
        if (day === today) {
          const r = random();
          status = r < 0.4 ? 'COMPLETED' : r < 0.6 ? 'IN_REVIEW' : r < 0.8 ? 'IN_PROGRESS' : 'PENDING';
        } else {
          status = random() < RELIABILITY[actor] ? 'COMPLETED' : random() < 0.5 ? 'PENDING' : 'IN_PROGRESS';
        }
        logs.push({ activityId, day, status, actor: status === 'COMPLETED' || a.assignee ? actor : null, base: a.xp });
      }
    }
  }

  // XP con el multiplicador de racha: los días ya completados de cada usuario real cuentan para su racha.
  const actors = [...new Set(logs.filter((l) => l.status === 'COMPLETED').map((l) => l.actor))];
  const summary = new Map();
  for (const key of actors) {
    const existingDays = (await client.query(
      `SELECT DISTINCT execution_date::text AS d FROM activity_logs WHERE user_id = $1 AND status = 'COMPLETED'`,
      [ids[key]],
    )).rows.map((r) => r.d);
    const mine = logs.filter((l) => l.actor === key && l.status === 'COMPLETED').sort((x, y) => x.day.localeCompare(y.day));
    for (const l of mine) {
      const { streak } = streakOf([...existingDays.filter((d) => d <= l.day), ...mine.filter((m) => m.day <= l.day).map((m) => m.day)]);
      const multiplier = Number((1 + Math.min(streak, settings.maxStreakDays) * settings.streakBonusPerDay).toFixed(2));
      l.xp = Math.floor(l.base * multiplier);
    }
    summary.set(key, { xp: mine.reduce((s, l) => s + l.xp, 0) });
  }

  // Monedas por completación, con el tope diario que cuenta tareas y enfoque ya ganados ese día.
  const offsets = {};
  for (const key of actors) offsets[key] = await ledgerOffset(ids[key]);
  const earnedPerDay = new Map();
  for (const key of actors) {
    const rows = (await client.query(
      `SELECT (created_at AT TIME ZONE 'UTC')::date::text AS d, sum(amount)::int AS s FROM coin_transactions
       WHERE user_id = $1 AND type IN ('EARN_TASK', 'EARN_FOCUS') GROUP BY 1`,
      [ids[key]],
    )).rows;
    earnedPerDay.set(key, new Map(rows.map((r) => [r.d, r.s])));
  }

  for (const l of logs) {
    const completed = l.status === 'COMPLETED';
    const doneAt = completed ? completedAtFor(l.day) : null;
    const logId = (await client.query(
      `INSERT INTO activity_logs (activity_id, user_id, execution_date, status, xp_earned, completed_at, status_changed_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $3::date + time '08:00') RETURNING id`,
      [l.activityId, l.actor ? ids[l.actor] : null, l.day, l.status, completed ? l.xp : 0, doneAt,
        completed ? doneAt : l.status === 'PENDING' ? null : touchedAtFor(l.day)],
    )).rows[0].id;
    if (!completed) continue;
    const perDay = earnedPerDay.get(l.actor);
    const used = perDay.get(l.day) ?? 0;
    const coins = Math.max(0, Math.min(Math.floor(l.xp * settings.coinRate), settings.dailyCoinCap - used));
    if (coins > 0) {
      perDay.set(l.day, used + coins);
      await client.query(
        `INSERT INTO coin_transactions (user_id, amount, type, reference_id, balance_after, created_at) VALUES ($1, $2, 'EARN_TASK', $3, 0, $4)`,
        [ids[l.actor], coins, logId, doneAt],
      );
    }
  }

  for (const key of actors) {
    await client.query(`UPDATE users SET total_xp = total_xp + $2 WHERE id = $1`, [ids[key], summary.get(key).xp]);
    await rebuildLedger(ids[key], offsets[key]);
    await refreshStreakAndLevel(ids[key], settings.levelFactor);
  }
  return { logs: logs.length, ids };
}

await client.connect();
try {
  const exists = await client.query(`SELECT to_regclass('public.users') AS t`);
  if (!exists.rows[0].t) {
    console.error('Las tablas no existen todavía. Arranca el backend una vez (yarn start:dev) y vuelve a ejecutar.');
    process.exit(1);
  }
  const s = (await client.query(`SELECT * FROM gamification_settings ORDER BY id LIMIT 1`)).rows[0] ?? {};
  const settings = {
    streakBonusPerDay: Number(s.streak_bonus_per_day ?? 0.05),
    maxStreakDays: Number(s.max_streak_days ?? 10),
    levelFactor: Number(s.level_factor ?? 0.1),
    coinRate: Number(s.coin_rate ?? 0.5),
    dailyCoinCap: Number(s.daily_coin_cap ?? 200),
  };

  const found = (await client.query(`SELECT id, username, system_role FROM users WHERE username = ANY($1)`, [[MAIN, SECOND]])).rows;
  const byName = Object.fromEntries(found.map((r) => [r.username, r]));
  for (const name of [MAIN, SECOND]) {
    if (!byName[name]) throw new Error(`No existe el usuario "${name}".`);
    if (byName[name].system_role === 'SUPER_ADMIN') throw new Error(`"${name}" es administrador y no puede usar proyectos.`);
  }
  const real = { main: byName[MAIN].id, second: byName[SECOND].id };

  await client.query('BEGIN');
  const removed = await removeSeeded(real, settings.levelFactor);
  if (process.argv.includes('--remove')) {
    await client.query('COMMIT');
    console.log(`Datos de equipo quitados: ${removed.projects} proyectos y ${removed.team} compañeros.`);
  } else {
    const { logs, ids } = await seedTeam(real, settings);
    const dryRun = process.argv.includes('--dry-run');
    if (dryRun) console.log('--dry-run: nada se guarda. Así quedaría:\n');
    console.log(`Cargados ${PROJECTS.length} proyectos con ${logs} registros de actividad (${HISTORY_DAYS} días) para ${MAIN} y ${SECOND}.`);
    console.log(`Compañeros nuevos (contraseña ${PASSWORD}): ${TEAM.map((t) => `equipo.${t.key}@gamijira.demo`).join(', ')}\n`);
    const rows = (await client.query(
      `SELECT username, total_xp, current_level, current_streak, coin_balance FROM users WHERE id = ANY($1) ORDER BY total_xp DESC`,
      [Object.values(ids)],
    )).rows;
    for (const r of rows) console.log(`  ${r.username.padEnd(16)} Nivel ${r.current_level} · ${r.total_xp} XP · racha ${r.current_streak} · ${r.coin_balance} monedas`);
    await client.query(dryRun ? 'ROLLBACK' : 'COMMIT');
  }
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Error cargando los datos de equipo:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
