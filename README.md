# GamiJira — Backend (NestJS + TypeORM + PostgreSQL)

API RESTful para GamiJira: gestión de usuarios, autenticación JWT, proyectos colaborativos con control de roles, actividades únicas y recurrentes, motor de gamificación (XP, rachas y niveles) y reportes analíticos agregados.

## Stack Tecnológico
- **Framework:** NestJS 12 (TypeScript estricto)
- **Base de Datos:** PostgreSQL (Neon Serverless / local) con `pgcrypto`
- **ORM:** TypeORM + consultas SQL parametrizadas y transacciones ACID con bloqueo pesimista
- **Autenticación:** Passport JWT + `ProjectRoleGuard` (`OWNER`, `MEMBER`, `VIEWER`)
- **Testing & Linting:** Vitest + Oxlint

## Configuración de Variables de Entorno (`.env`)

Copia `.env.example` a `.env` y configura las credenciales de PostgreSQL:

```env
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://usuario:password@host:5432/neondb?sslmode=require

DB_HOST=host
DB_PORT=5432
DB_USER=usuario
DB_PASSWORD=password
DB_NAME=neondb
DB_SSL=true

JWT_SECRET=tu_secreto_jwt_seguro
JWT_EXPIRES_IN=1d
```

> **Nota:** La base de datos requiere la extensión `pgcrypto` (`CREATE EXTENSION IF NOT EXISTS pgcrypto;`) para el cifrado de contraseñas con Blowfish (`crypt` / `gen_salt`).

## Instalación y Ejecución

1. Instalar dependencias:
   ```bash
   yarn install
   ```

2. Iniciar en modo desarrollo:
   ```bash
   yarn start:dev
   ```
   El servidor escuchará en `http://localhost:3000/api/v1` con CORS habilitado.

## Scripts Disponibles

- `yarn start:dev` — Levanta el servidor con recarga en caliente.
- `yarn build` — Compila el proyecto en `dist/`.
- `yarn test` — Ejecuta todas las pruebas unitarias con Vitest (132 tests en 23 archivos).
- `yarn typecheck` — Comprueba los tipos con `tsc --noEmit` (incluye los specs).
- `yarn lint` — Ejecuta el análisis estático con `oxlint --type-aware`.
- `yarn test:e2e` — Pruebas de integración contra Postgres real (ver más abajo).
- `node scripts/promote-admin.mjs correo@ejemplo.com` — Promueve a `SUPER_ADMIN` a un usuario ya registrado.
- `node scripts/set-password.mjs correo@ejemplo.com [contraseña]` — Cambia la contraseña de un usuario; sin contraseña genera una aleatoria y la imprime una sola vez.
- `node scripts/seed-demo.mjs [--remove]` — Carga datos de demostración (5 usuarios, 2 proyectos y 14 días de historial) para presentar la plataforma; ver "Datos de demostración".
- `node scripts/seed-team.mjs [--dry-run | --remove] [--users=principal,segundo]` — Carga 4 proyectos con 14 días de historial para dos usuarios reales (por defecto `mdavila2001` y `jperez`) y tres compañeros `equipo.*@gamijira.demo` (contraseña `Demo1234!`). Suma XP y monedas a lo que cada uno ya tenía y no toca sus otros proyectos; `--remove` lo deshace.
- `node scripts/cleanup-e2e.mjs [--dry-run]` — Borra los datos creados por la prueba end to end del frontend (usuarios `e2e_*@test.local`).

> Los scripts leen la conexión de `.env` (`DATABASE_URL` o `DB_*`), igual que el servidor.

## Reglas de negocio importantes

- **Estados de una ocurrencia y tablero kanban:** cada ocurrencia diaria de una actividad (`activity_logs`) pasa por `PENDING`, `IN_PROGRESS` y `IN_REVIEW` y termina en `COMPLETED`. `PATCH .../status` solo mueve entre los tres primeros (lo pueden usar `OWNER` y `MEMBER`; si la actividad está asignada a otra persona, solo el `OWNER`). `COMPLETED` se alcanza únicamente con `POST .../complete`, que es lo que otorga XP, racha y nivel; una ocurrencia completada queda bloqueada y moverla responde `409`.
- **Reportes y `IN_REVIEW`:** las tareas en revisión cuentan como trabajo en curso dentro de "en progreso" (resumen y avance por actividad), de modo que completadas + pendientes + en progreso siempre suman lo programado y el porcentaje de cumplimiento no las ignora.
- **Estadísticas de plataforma:** `GET /admin/stats` (solo `SUPER_ADMIN`) devuelve totales de usuarios, proyectos y actividades, completadas en total y en los últimos 7 días, XP otorgado, nivel promedio, racha máxima y los rankings de usuarios y proyectos más activos.
- **Administración de la gamificación:** un `SUPER_ADMIN` puede ajustar el XP de cualquier usuario (queda registrado en `xp_adjustments` con quién, cuánto y por qué; el XP nunca baja de 0), dar o quitar el rol de administrador a otros usuarios (no el propio), editar el XP base de actividades y configurar las reglas: bono de racha por día, días de racha con bono máximo y factor de la curva de niveles. Las reglas viven en la tabla `gamification_settings` (una sola fila, creada con los valores originales: 0.05, 10 y 0.1). Si cambia el factor de nivel, el nivel de todos los usuarios se recalcula con su XP actual. Cambiar el XP de una actividad no modifica lo ya ganado.
- **XP de una actividad:** solo un `SUPER_ADMIN` puede enviar `xpReward` al crear una actividad (para el resto responde `403`). Si se omite, la actividad vale 50 XP. El registro siempre crea usuarios `USER`; el primer administrador se crea con `scripts/promote-admin.mjs`. El rol viaja en el token: tras promover a alguien debe volver a iniciar sesión.
- **Fechas en UTC:** "hoy", las ocurrencias de actividades recurrentes, las rachas y los reportes usan la fecha UTC (`YYYY-MM-DD`). Desde las 20:00 en Bolivia (UTC-4) ya es el día siguiente en UTC.
- **Logs diarios:** las ocurrencias se generan de forma perezosa al consultar `today` y `my-daily`; además, los reportes **y el listado de proyectos** (`GET /projects`) rellenan los días que nadie abrió (hasta 90 días atrás y nunca antes de la creación de la actividad), de modo que cuentan como programados/pendientes y el progreso de la tarjeta coincide con el del reporte. El relleno es idempotente. Una actividad sin responsable queda con el log sin usuario hasta que alguien la completa (no se atribuye a quien abre `my-daily`).
- **Adelantar tareas:** `today`, `my-daily`, `.../complete` y `.../status` aceptan una fecha de hasta 7 días por delante (más allá responden `400`). En una fecha futura la actividad tiene que estar programada ese día (si no, `400`). Completar una ocurrencia futura da el XP y las monedas en el momento y cuenta para la racha de **hoy**: `last_completed_date` nunca queda en el futuro. Cada ocurrencia se completa una sola vez, así que adelantar no da más XP que hacer las tareas a su tiempo. Las misiones y el contrato del día cuentan por `completed_at`, así que lo adelantado suma para hoy; los reportes cuentan por `execution_date` y lo muestran en su día.
- **Actividades semanales:** una recurrencia `WEEKLY` debe incluir al menos un día (`recurrencePattern.days`, 1 = lunes … 7 = domingo); sin días nunca se programaría y el API responde `400`.
- **Buscador de usuarios:** `GET /users?search=` exige al menos 2 caracteres; con menos devuelve una lista vacía.
- **JWT:** en producción `JWT_SECRET` es obligatorio (el servidor no arranca sin él).

## Datos de demostración

Para una presentación conviene tener historial: sin él las gráficas de tendencia salen planas. `scripts/seed-demo.mjs` crea usuarios `demo.*@gamijira.demo` con 14 días de actividad coherente (el XP, el nivel y la racha de cada usuario se calculan con las mismas reglas del backend).

```bash
yarn start:dev            # una vez, para que se creen las tablas
node scripts/seed-demo.mjs
```

Contraseña de todos: `Demo1234!`. Usuarios: `demo.admin@` (administrador), `demo.ana@` (dueña del proyecto principal), `demo.beto@` y `demo.carla@` (miembros) y `demo.diego@` (visor). El script solo toca esos usuarios y sus proyectos, es idempotente y `--remove` los borra. No se ejecuta con `NODE_ENV=production` salvo con `--force`.

## Seguridad HTTP

- **Cabeceras:** `helmet` agrega `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy` y otras, y se oculta `X-Powered-By`.
- **Límite de intentos en `/auth`:** `POST /auth/login` y `POST /auth/register` responden `429` con un mensaje en español al superar el límite. El login cuenta **por IP** y **por cuenta** (correo, sin distinguir mayúsculas), así que quien prueba contraseñas contra un correo se bloquea sin afectar a otras personas que comparten su IP. El registro solo cuenta por IP. El bloqueo aplica aunque se acierte la contraseña.

| Variable | Por defecto | Qué controla |
|---|---|---|
| `AUTH_RATE_LIMIT_IP` | `30` | Intentos por IP y ventana |
| `AUTH_RATE_LIMIT_ACCOUNT` | `8` | Intentos de login por cuenta y ventana |
| `AUTH_RATE_LIMIT_WINDOW_SECONDS` | `60` | Duración de la ventana |
| `TRUST_PROXY` | sin definir | Detrás de un proxy inverso (Render, nginx, Vercel…) define `1` (saltos de proxy) para que el límite use la IP real del cliente; sin esto todos los usuarios compartirían la IP del proxy |

## CORS

Por defecto se aceptan todos los orígenes (cómodo en desarrollo). En producción define `CORS_ORIGINS` con la lista de orígenes permitidos separada por comas, por ejemplo `CORS_ORIGINS=https://gamijira.ejemplo.com`. La ruta raíz `GET /api/v1` es pública y sirve de health check.

## Integración continua

`.github/workflows/ci.yml` se ejecuta en cada pull request y en cada push a `master`:

- **verify:** `yarn install --immutable`, `yarn build`, `yarn typecheck`, `yarn lint` y `yarn test`.
- **integration:** `yarn test:e2e` contra un Postgres 16 de servicio, en `UTC` y en `America/La_Paz`.

## Pruebas

- `yarn test` ejecuta las pruebas unitarias (no necesita base de datos).
- `test/reports.e2e-spec.ts` ejecuta el SQL real de reportes, rachas y `my-daily` contra Postgres. **Borra y recrea el esquema**, por eso solo corre si defines `TEST_DATABASE_URL` apuntando a una base **desechable** (nunca la de `.env`):
  ```bash
  docker run --rm -d -p 55433:5432 -e POSTGRES_PASSWORD=test postgres:16-alpine
  TEST_DATABASE_URL=postgresql://postgres:test@localhost:55433/postgres yarn test:e2e
  ```
  Conviene probarla también con `TZ=America/La_Paz` para comprobar que las fechas no dependen de la zona horaria del servidor.

## Endpoints Principales (`/api/v1`)

- **Auth:** `POST /auth/register`, `POST /auth/login`
- **Users:** `GET /users?search=`
- **Projects:** `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `POST /projects/:id/members`, `DELETE /projects/:id/members/:userId`
- **Activities:** `PATCH /projects/:projectId/activities/:activityId/status` (mover una tarjeta del tablero: `{ status: PENDING | IN_PROGRESS | IN_REVIEW, executionDate? }`), `GET /activities/my-daily`, `GET /projects/:projectId/activities` (todas, con su programación), `GET /projects/:projectId/activities/today`, `POST /projects/:projectId/activities`, `POST /projects/:projectId/activities/:activityId/complete`
- **Gamification:** `GET /gamification/settings` (reglas vigentes: bono de racha, días máximos y factor de nivel; lectura para cualquier usuario autenticado, la edición es solo de `SUPER_ADMIN` en `/admin/gamification`)
- **Admin** (exige rol `SUPER_ADMIN` vigente en la base, no solo en el token):
  `GET /admin/users?search=`, `POST /admin/users/:id/xp` (`{ delta, reason }`), `PATCH /admin/users/:id/role`,
  `GET /admin/activities?search=`, `PATCH /admin/activities/:id` (`{ xpReward }`),
  `GET /admin/gamification`, `PUT /admin/gamification`, `GET /admin/stats` (estadísticas globales de la plataforma)
- **Reports:** `GET /projects/:projectId/reports/summary`, `GET /projects/:projectId/reports/trends?from=&to=`, `GET /projects/:projectId/reports/members`, `GET /projects/:projectId/reports/activities` (avance por actividad)
