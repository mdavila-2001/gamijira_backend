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
- `yarn test` — Ejecuta todas las pruebas unitarias con Vitest.
- `yarn lint` — Ejecuta el análisis estático con `oxlint --type-aware`.
- `yarn test:e2e` — Pruebas de integración contra Postgres real (ver más abajo).
- `node scripts/promote-admin.mjs correo@ejemplo.com` — Promueve a `SUPER_ADMIN` a un usuario ya registrado.
- `node scripts/set-password.mjs correo@ejemplo.com [contraseña]` — Cambia la contraseña de un usuario; sin contraseña genera una aleatoria y la imprime una sola vez.
- `node scripts/cleanup-e2e.mjs [--dry-run]` — Borra los datos creados por la prueba end to end del frontend (usuarios `e2e_*@test.local`).

> Los scripts leen la conexión de `.env` (`DATABASE_URL` o `DB_*`), igual que el servidor.

## Reglas de negocio importantes

- **XP de una actividad:** solo un `SUPER_ADMIN` puede enviar `xpReward` al crear una actividad (para el resto responde `403`). Si se omite, la actividad vale 50 XP. El registro siempre crea usuarios `USER`; el primer administrador se crea con `scripts/promote-admin.mjs`. El rol viaja en el token: tras promover a alguien debe volver a iniciar sesión.
- **Fechas en UTC:** "hoy", las ocurrencias de actividades recurrentes, las rachas y los reportes usan la fecha UTC (`YYYY-MM-DD`). Desde las 20:00 en Bolivia (UTC-4) ya es el día siguiente en UTC.
- **Logs diarios:** las ocurrencias se generan de forma perezosa al consultar `today` y `my-daily`; además, los reportes rellenan los días que nadie abrió (hasta 90 días atrás y nunca antes de la creación de la actividad), de modo que cuentan como programados/pendientes.
- **Buscador de usuarios:** `GET /users?search=` exige al menos 2 caracteres; con menos devuelve una lista vacía.
- **JWT:** en producción `JWT_SECRET` es obligatorio (el servidor no arranca sin él).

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
- **Activities:** `GET /activities/my-daily`, `GET /projects/:projectId/activities` (todas, con su programación), `GET /projects/:projectId/activities/today`, `POST /projects/:projectId/activities`, `POST /projects/:projectId/activities/:activityId/complete`
- **Reports:** `GET /projects/:projectId/reports/summary`, `GET /projects/:projectId/reports/trends?from=&to=`, `GET /projects/:projectId/reports/members`, `GET /projects/:projectId/reports/activities` (avance por actividad)
