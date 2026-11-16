// Cambia la contraseña de un usuario existente.
// Uso: node scripts/set-password.mjs correo@ejemplo.com [nuevaContraseña]
// Sin contraseña, genera una aleatoria y la imprime una sola vez.
// El hash lo calcula Postgres (pgcrypto), igual que en el registro.
import { randomBytes } from 'node:crypto';
import pg from 'pg';

try {
  process.loadEnvFile?.();
} catch {
  // sin .env: se usan las variables del entorno
}

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Uso: node scripts/set-password.mjs correo@ejemplo.com [nuevaContraseña]');
  process.exit(1);
}

const generated = !process.argv[3];
const password = process.argv[3] ?? `${randomBytes(9).toString('base64url')}#1aA`;
if (password.length < 8) {
  console.error('La contraseña debe tener al menos 8 caracteres.');
  process.exit(1);
}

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

await client.connect();
try {
  const { rowCount } = await client.query(
    `UPDATE users SET password_hash = crypt($2, gen_salt('bf', 10)) WHERE email = $1`,
    [email, password],
  );
  if (rowCount === 0) {
    console.error(`No existe un usuario con el correo ${email}.`);
    process.exitCode = 1;
  } else {
    console.log(`Contraseña actualizada para ${email}.`);
    if (generated) {
      console.log(`Contraseña nueva (guárdala, no se vuelve a mostrar): ${password}`);
    }
  }
} finally {
  await client.end();
}
