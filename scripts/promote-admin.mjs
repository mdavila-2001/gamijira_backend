// Promueve a SUPER_ADMIN a un usuario ya registrado.
// Uso: node scripts/promote-admin.mjs correo@ejemplo.com
// Lee la conexión de .env (DATABASE_URL o DB_*), igual que el backend.
import pg from 'pg';

try {
  process.loadEnvFile?.();
} catch {
  // sin .env: se usan las variables del entorno
}

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Uso: node scripts/promote-admin.mjs correo@ejemplo.com');
  process.exit(1);
}

const url = process.env.DATABASE_URL;
const useSsl =
  process.env.DB_SSL === 'true' || Boolean(url?.includes('sslmode=require'));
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

await client.connect();
try {
  const { rowCount } = await client.query(
    `UPDATE users SET system_role = 'SUPER_ADMIN' WHERE email = $1`,
    [email],
  );
  if (rowCount === 0) {
    console.error(`No existe un usuario con el correo ${email}. Regístralo primero.`);
    process.exitCode = 1;
  } else {
    console.log(`${email} ahora es SUPER_ADMIN. Debe volver a iniciar sesión.`);
  }
} finally {
  await client.end();
}
