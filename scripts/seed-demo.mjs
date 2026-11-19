// Carga datos de demostración para presentar la plataforma (feria / defensa).
// Uso:  node scripts/seed-demo.mjs            (crea o recrea los datos demo)
//       node scripts/seed-demo.mjs --remove   (borra los datos demo)
//
// - Solo toca usuarios con correo demo.*@gamijira.demo y sus proyectos; no
//   borra nada más, y se puede ejecutar varias veces (idempotente).
// - Requiere que las tablas existan: arranca el backend una vez (yarn start:dev).
// - Lee la conexión de .env (DATABASE_URL o DB_*), igual que el backend.
// - El historial son 14 días de actividad generados con una semilla fija, así
//   que las gráficas salen siempre iguales. XP, nivel y racha de cada usuario
//   se calculan con las mismas reglas que el backend (bono 5 % por día de
//   racha hasta 10 días; nivel = floor(0,1 · √XP) + 1).
import pg from 'pg';

try {
  process.loadEnvFile?.();
} catch {
  // sin .env: se usan las variables del entorno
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

// ---------- fechas UTC (igual que el backend) ----------
const iso = (d) => d.toISOString().split('T')[0];
const today = iso(new Date());
const addDays = (isoDate, n) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
const isoDow = (isoDate) => new Date(`${isoDate}T00:00:00Z`).getUTCDay() || 7;
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86_400_000);

// ---------- aleatoriedad reproducible ----------
let seed = 20260514;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ---------- datos de demostración ----------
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

  const earned = new Map(); // key usuario -> [{ date, base }]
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

  // XP, racha y nivel por usuario, con las mismas reglas que completeActivity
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

  // cada log completado recibe el XP calculado para (usuario, día, base)
  const queue = new Map();
  for (const [key, items] of earned) queue.set(key, [...items]);

  for (const l of logs) {
    let xp = 0;
    if (l.status === 'COMPLETED') {
      const list = queue.get(l.actor);
      const idx = list.findIndex((it) => it.date === l.day && it.base === l.base);
      xp = list.splice(idx, 1)[0].xp;
    }
    await client.query(
      `INSERT INTO activity_logs (activity_id, user_id, execution_date, status, xp_earned, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [l.activityId, l.actor ? ids[l.actor] : null, l.day, l.status, xp, l.status === 'COMPLETED' ? `${l.day}T17:00:00Z` : null],
    );
  }

  for (const [key, s] of stats) {
    await client.query(
      `UPDATE users SET total_xp = $2, current_level = $3, current_streak = $4, last_completed_date = $5 WHERE id = $1`,
      [ids[key], s.totalXp, s.level, s.streak, s.last],
    );
  }
  return { logs: logs.length, stats };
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
    const { logs, stats } = await seed_();
    await client.query('COMMIT');
    console.log(`Datos demo cargados: ${USERS.length} usuarios, ${PROJECTS.length} proyectos, ${logs} registros de actividad.\n`);
    console.log('Contraseña de todos: ' + PASSWORD + '\n');
    for (const u of USERS) {
      const s = stats.get(u.key);
      const extra = s ? `  Nivel ${s.level} · ${s.totalXp} XP · racha ${s.streak}` : '';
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
