import pg from 'pg';

try {
  process.loadEnvFile?.();
} catch {
}

const PASSWORD = 'Demo1234!';
const DEMO_EMAIL_LIKE = 'demo.%@gamijira.demo';
const HISTORY_DAYS = 14;

if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
  console.error('NODE_ENV=production: no se cargan datos demo (usa --force si es a propósito).');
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

let seed = 20260514;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const USERS = [
  { key: 'admin', first: 'Admin', last: 'Gamijira', role: 'SUPER_ADMIN', reliability: 0 },
  { key: 'ana', first: 'Ana', last: 'Torres', role: 'USER', reliability: 0.92 },
  { key: 'beto', first: 'Beto', last: 'Quispe', role: 'USER', reliability: 0.78 },
  { key: 'carla', first: 'Carla', last: 'Mamani', role: 'USER', reliability: 0.62 },
  { key: 'diego', first: 'Diego', last: 'Rojas', role: 'USER', reliability: 0 },
];

const PROJECTS = [
  {
    name: 'Feria de Ciencias 2026',
    description: 'Preparar, documentar y defender el proyecto GamiJira.',
    owner: 'ana',
    members: [['beto', 'MEMBER'], ['carla', 'MEMBER'], ['diego', 'VIEWER']],
    activities: [
      { title: 'Estudiar 1 hora de Angular', type: 'RECURRING', pattern: { freq: 'DAILY' }, assignee: 'ana', xp: 50 },
      { title: 'Revisar pull requests', type: 'RECURRING', pattern: { freq: 'WEEKDAYS' }, assignee: 'beto', xp: 40 },
      { title: 'Reunión semanal de equipo', type: 'RECURRING', pattern: { freq: 'WEEKLY', days: [1, 4] }, assignee: null, xp: 60 },
      { title: 'Practicar la defensa', type: 'RECURRING', pattern: { freq: 'WEEKDAYS' }, assignee: null, xp: 30 },
      { title: 'Documentar la API', type: 'ONCE', dueOffset: -9, assignee: 'beto', xp: 80 },
      { title: 'Diseñar el afiche', type: 'ONCE', dueOffset: -5, assignee: 'carla', xp: 70 },
      { title: 'Ensayo general con el jurado', type: 'ONCE', dueOffset: 0, assignee: null, xp: 100 },
    ],
  },
  {
    name: 'Hábitos saludables',
    description: 'Rutinas diarias del equipo para mantener el ritmo.',
    owner: 'beto',
    members: [['ana', 'MEMBER']],
    activities: [
      { title: 'Beber 2 litros de agua', type: 'RECURRING', pattern: { freq: 'DAILY' }, assignee: null, xp: 30 },
      { title: 'Caminar 30 minutos', type: 'RECURRING', pattern: { freq: 'DAILY' }, assignee: 'beto', xp: 50 },
    ],
  },
];

const appliesOn = (a, day) => {
  if (a.type === 'ONCE') return day === a.dueDate;
  const { freq, days } = a.pattern;
  if (freq === 'DAILY') return true;
  if (freq === 'WEEKDAYS') return isoDow(day) <= 5;
  return Boolean(days?.includes(isoDow(day)));
};

async function removeDemo() {
  await client.query(
    `DELETE FROM projects WHERE owner_id IN (SELECT id FROM users WHERE email LIKE $1)`,
    [DEMO_EMAIL_LIKE],
  );
  const res = await client.query(`DELETE FROM users WHERE email LIKE $1`, [DEMO_EMAIL_LIKE]);
  return res.rowCount ?? 0;
}

/** Hora de cierre de una tarea de demo: las de días pasados a las 17:00 UTC; las de hoy siempre ya ocurridas (nunca en el futuro). */
const completedAtFor = (day) =>
  day === today ? new Date(Math.max(Date.parse(`${today}T00:01:00Z`), Date.now() - 2 * 3_600_000)).toISOString() : `${day}T17:00:00Z`;

const COIN_RATE = 0.5;
const DAILY_COIN_CAP = 200;

/** Movimientos del libro de un usuario, ordenados, con saldo corriente; null si el saldo bajaría de 0. */
const withRunningBalance = (rows) => {
  const sorted = [...rows].sort((x, y) => x.at.localeCompare(y.at));
  let balance = 0;
  const out = [];
  for (const r of sorted) {
    balance += r.amount;
    if (balance < 0) return null;
    out.push({ ...r, balanceAfter: balance });
  }
  return out;
};

/**
 * Economía de la demo: monedas ganadas por cada tarea completada (con el tope diario), y para Ana un día
 * de actividad extra: una misión, un enfoque, compras en la tienda y una recompensa propia canjeada.
 * El libro siempre cuadra con `users.coin_balance`.
 */
async function seedEconomy(ids, earnedLogs) {
  const shop = (await client.query(`SELECT id, code FROM shop_items WHERE code = ANY($1)`, [['STREAK_FREEZE', 'PALETTE_ARCANE', 'TITLE_CHRONICLER', 'VISOR_TACTICAL']])).rows;
  const itemId = Object.fromEntries(shop.map((r) => [r.code, r.id]));
  const hasShop = shop.length === 4;
  const summary = new Map();

  for (const key of new Set(earnedLogs.map((e) => e.actor))) {
    const mine = earnedLogs.filter((e) => e.actor === key).sort((x, y) => x.at.localeCompare(y.at));
    const perDay = new Map();
    const rows = [];
    for (const e of mine) {
      const day = e.at.slice(0, 10);
      const used = perDay.get(day) ?? 0;
      const coins = Math.max(0, Math.min(Math.floor(e.xp * COIN_RATE), DAILY_COIN_CAP - used));
      if (coins > 0) {
        perDay.set(day, used + coins);
        rows.push({ at: e.at, amount: coins, type: 'EARN_TASK', ref: e.id });
      }
    }

    let extras = null;
    if (key === 'ana' && hasShop) {
      const yesterday = addDays(today, -1);
      const focus = (await client.query(
        `INSERT INTO focus_sessions (user_id, planned_minutes, status, started_at, ended_at, reward_coins)
         VALUES ($1, 25, 'COMPLETED', $2, $3, 10) RETURNING id`,
        [ids[key], `${yesterday}T16:00:00Z`, `${yesterday}T16:25:00Z`],
      )).rows[0].id;
      const custom = (await client.query(
        `INSERT INTO shop_items (name, description, category, price, min_level, max_stock, effect_key, scope, owner_user_id)
         VALUES ('Tarde de cine', '', 'CUSTOM', 150, 1, 1, 'custom', 'USER_CUSTOM', $1) RETURNING id`,
        [ids[key]],
      )).rows[0].id;
      const quest = (await client.query(
        `INSERT INTO reward_claims (user_id, kind, reference_key) VALUES ($1, 'QUEST_DAY', $2) RETURNING id`,
        [ids[key], `FIRST_TASK:${today}`],
      )).rows[0].id;
      const pact = (await client.query(
        `INSERT INTO commitment_contracts (user_id, contract_date, stake_coins, payout_coins, target_completions, status, settled_at)
         VALUES ($1, $2, 40, 60, 3, 'WON', $3) RETURNING id`,
        [ids[key], yesterday, `${yesterday}T20:00:00Z`],
      )).rows[0].id;
      await client.query(
        `UPDATE users SET avatar_config = '{"skinTone":"s3","hairStyle":"h2","hairColor":"c3","accentKey":"arcane"}'::jsonb WHERE id = $1`,
        [ids[key]],
      );
      extras = [
        { at: `${yesterday}T12:00:00Z`, amount: -40, type: 'CONTRACT_STAKE', ref: pact },
        { at: `${yesterday}T20:00:00Z`, amount: 60, type: 'CONTRACT_PAYOUT', ref: pact },
        { at: `${yesterday}T18:30:00Z`, amount: -150, type: 'SPEND_SHOP', ref: itemId.VISOR_TACTICAL },
        { at: `${yesterday}T16:25:00Z`, amount: 10, type: 'EARN_FOCUS', ref: focus },
        { at: `${yesterday}T18:00:00Z`, amount: -80, type: 'SPEND_SHOP', ref: itemId.STREAK_FREEZE },
        { at: `${yesterday}T18:05:00Z`, amount: -100, type: 'SPEND_SHOP', ref: itemId.TITLE_CHRONICLER },
        { at: `${yesterday}T18:10:00Z`, amount: -200, type: 'SPEND_SHOP', ref: itemId.PALETTE_ARCANE },
        { at: `${yesterday}T18:20:00Z`, amount: -150, type: 'SPEND_SHOP', ref: custom },
        { at: `${today}T08:00:00Z`, amount: 15, type: 'EARN_QUEST', ref: quest },
      ];
      await client.query(`INSERT INTO user_inventory (user_id, item_id, quantity, is_equipped) VALUES ($1, $2, 1, false), ($1, $3, 1, true), ($1, $4, 1, false), ($1, $5, 1, true)`,
        [ids[key], itemId.STREAK_FREEZE, itemId.TITLE_CHRONICLER, itemId.PALETTE_ARCANE, itemId.VISOR_TACTICAL]);
    }

    const ledger = withRunningBalance([...rows, ...(extras ?? [])]) ?? withRunningBalance(rows) ?? [];
    for (const r of ledger) {
      await client.query(
        `INSERT INTO coin_transactions (user_id, amount, type, reference_id, balance_after, created_at) VALUES ($1, $2, $3, $4, $5, $6)`,
        [ids[key], r.amount, r.type, r.ref, r.balanceAfter, r.at],
      );
    }
    const finalBalance = ledger.length ? ledger[ledger.length - 1].balanceAfter : 0;
    await client.query(`UPDATE users SET coin_balance = $2 WHERE id = $1`, [ids[key], finalBalance]);
    summary.set(key, finalBalance);
  }
  return summary;
}

async function seed_() {
  const ids = {};
  for (const u of USERS) {
    const { rows } = await client.query(
      `INSERT INTO users (email, username, password_hash, first_name, paternal_surname, system_role)
       VALUES ($1, $2, crypt($3, gen_salt('bf', 10)), $4, $5, $6) RETURNING id`,
      [`demo.${u.key}@gamijira.demo`, `demo_${u.key}`, PASSWORD, u.first, u.last, u.role],
    );
    ids[u.key] = rows[0].id;
  }

  const earned = new Map();
  const addEarned = (key, date, base) => {
    if (!earned.has(key)) earned.set(key, []);
    earned.get(key).push({ date, base });
  };
  const logs = [];
  const createdDay = addDays(today, -HISTORY_DAYS);

  for (const p of PROJECTS) {
    const { rows } = await client.query(
      `INSERT INTO projects (name, description, owner_id) VALUES ($1, $2, $3) RETURNING id`,
      [p.name, p.description, ids[p.owner]],
    );
    const projectId = rows[0].id;
    await client.query(
      `INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'OWNER')`,
      [projectId, ids[p.owner]],
    );
    for (const [key, role] of p.members) {
      await client.query(
        `INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, $3)`,
        [projectId, ids[key], role],
      );
    }

    const doers = [p.owner, ...p.members.filter(([, r]) => r !== 'VIEWER').map(([k]) => k)];
    for (const a of p.activities) {
      a.dueDate = a.type === 'ONCE' ? addDays(today, a.dueOffset) : null;
      const created = a.type === 'ONCE' ? addDays(a.dueDate, -3) : createdDay;
      const insert = await client.query(
        `INSERT INTO activities (project_id, assigned_to, title, activity_type, recurrence_pattern, xp_reward, due_date, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date + time '08:00') RETURNING id`,
        [projectId, a.assignee ? ids[a.assignee] : null, a.title, a.type, a.pattern ? JSON.stringify(a.pattern) : null, a.xp, a.dueDate, created],
      );
      const activityId = insert.rows[0].id;

      for (let day = created; day <= today; day = addDays(day, 1)) {
        if (!appliesOn(a, day)) continue;
        const actor = a.assignee ?? doers[Math.floor(random() * doers.length)];
        const reliability = USERS.find((u) => u.key === actor).reliability;
        const isToday = day === today;
        let status;
        if (isToday) {
          const r = random();
          status = r < 0.4 ? 'COMPLETED' : r < 0.6 ? 'IN_REVIEW' : r < 0.8 ? 'IN_PROGRESS' : 'PENDING';
        } else {
          status = random() < reliability ? 'COMPLETED' : random() < 0.5 ? 'PENDING' : 'IN_PROGRESS';
        }
        const completed = status === 'COMPLETED';
        if (completed) addEarned(actor, day, a.xp);
        logs.push({ activityId, day, status, actor: completed || a.assignee ? actor : null, base: a.xp });
      }
    }
  }

  const stats = new Map();
  for (const [key, items] of earned) {
    items.sort((x, y) => x.date.localeCompare(y.date));
    let streak = 0;
    let last = null;
    let totalXp = 0;
    for (const it of items) {
      if (last === null) streak = 1;
      else {
        const diff = daysBetween(last, it.date);
        streak = diff === 0 ? Math.max(1, streak) : diff === 1 ? streak + 1 : 1;
      }
      last = it.date;
      const multiplier = Number((1 + Math.min(streak, 10) * 0.05).toFixed(2));
      it.xp = Math.floor(it.base * multiplier);
      totalXp += it.xp;
    }
    stats.set(key, { totalXp, streak, last, level: totalXp <= 0 ? 1 : Math.floor(0.1 * Math.sqrt(totalXp)) + 1 });
  }

  const earnedLogs = [];
  const queue = new Map();
  for (const [key, items] of earned) queue.set(key, [...items]);

  for (const l of logs) {
    let xp = 0;
    if (l.status === 'COMPLETED') {
      const list = queue.get(l.actor);
      const idx = list.findIndex((it) => it.date === l.day && it.base === l.base);
      xp = list.splice(idx, 1)[0].xp;
    }
    const inserted = await client.query(
      `INSERT INTO activity_logs (activity_id, user_id, execution_date, status, xp_earned, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [l.activityId, l.actor ? ids[l.actor] : null, l.day, l.status, xp, l.status === 'COMPLETED' ? completedAtFor(l.day) : null],
    );
    if (l.status === 'COMPLETED' && xp > 0) earnedLogs.push({ actor: l.actor, id: inserted.rows[0].id, at: completedAtFor(l.day), xp });
  }

  for (const [key, s] of stats) {
    await client.query(
      `UPDATE users SET total_xp = $2, current_level = $3, current_streak = $4, last_completed_date = $5 WHERE id = $1`,
      [ids[key], s.totalXp, s.level, s.streak, s.last],
    );
  }
  // Un descanso pasado de Ana: una tarea única que vencía justo ese día y quedó sin completar. Queda excusada:
  // la demo muestra el % de cumplimiento sin castigo y la nota "N tareas excusadas por día de descanso".
  const hasRestTable = (await client.query(`SELECT to_regclass('public.user_rest_days') AS t`)).rows[0].t;
  if (hasRestTable) {
    const restDay = addDays(today, -6);
    const project = (await client.query(
      `SELECT p.id FROM projects p JOIN project_members m ON m.project_id = p.id
       WHERE m.user_id = $1 AND p.owner_id IN (SELECT id FROM users WHERE email LIKE $2) ORDER BY p.created_at LIMIT 1`,
      [ids.ana, DEMO_EMAIL_LIKE],
    )).rows[0]?.id;
    if (project) {
      const activity = (await client.query(
        `INSERT INTO activities (project_id, assigned_to, title, activity_type, due_date, xp_reward)
         VALUES ($1, $2, 'Preparar la exposición (día de descanso)', 'ONCE', $3, 60) RETURNING id`,
        [project, ids.ana, restDay],
      )).rows[0].id;
      await client.query(
        `INSERT INTO activity_logs (activity_id, user_id, execution_date, status, xp_earned) VALUES ($1, $2, $3, 'PENDING', 0)`,
        [activity, ids.ana, restDay],
      );
      await client.query(`INSERT INTO user_rest_days (user_id, rest_date) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [ids.ana, restDay]);
    }
  }
  const coins = await seedEconomy(ids, earnedLogs);
  return { logs: logs.length, stats, coins };
}

await client.connect();
try {
  const exists = await client.query(`SELECT to_regclass('public.users') AS t`);
  if (!exists.rows[0].t) {
    console.error('Las tablas no existen todavía. Arranca el backend una vez (yarn start:dev) y vuelve a ejecutar.');
    process.exit(1);
  }
  await client.query('BEGIN');
  const removed = await removeDemo();
  if (process.argv.includes('--remove')) {
    await client.query('COMMIT');
    console.log(`Datos demo borrados (${removed} usuarios).`);
  } else {
    const { logs, stats, coins } = await seed_();
    await client.query('COMMIT');
    console.log(`Datos demo cargados: ${USERS.length} usuarios, ${PROJECTS.length} proyectos, ${logs} registros de actividad.\n`);
    console.log('Contraseña de todos: ' + PASSWORD + '\n');
    for (const u of USERS) {
      const s = stats.get(u.key);
      const extra = s ? `  Nivel ${s.level} · ${s.totalXp} XP · racha ${s.streak} · ${coins.get(u.key) ?? 0} monedas` : '';
      console.log(`  demo.${u.key}@gamijira.demo  (${u.role === 'SUPER_ADMIN' ? 'administrador' : u.key === 'diego' ? 'visor' : 'jugador'})${extra}`);
    }
  }
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Error cargando los datos demo:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
