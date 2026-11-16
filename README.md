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

## Endpoints Principales (`/api/v1`)

- **Auth:** `POST /auth/register`, `POST /auth/login`
- **Users:** `GET /users?search=`
- **Projects:** `GET /projects`, `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `POST /projects/:id/members`, `DELETE /projects/:id/members/:userId`
- **Activities:** `GET /activities/my-daily`, `GET /projects/:projectId/activities/today`, `POST /projects/:projectId/activities`, `POST /projects/:projectId/activities/:activityId/complete`
- **Reports:** `GET /projects/:projectId/reports/summary`, `GET /projects/:projectId/reports/trends?from=&to=`, `GET /projects/:projectId/reports/members`
