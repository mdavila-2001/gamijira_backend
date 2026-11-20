import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_MESSAGES } from '../../common/constants/auth-messages.constant.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import {
  AUTH_THROTTLE_MESSAGE,
  emailTracker,
  getAuthThrottlerOptions,
} from './auth-throttle.config.js';

const credentials = (email: string) => ({ email, password: 'Passw0rd!x' });
const newUser = (n: number) => ({
  email: `user${n}@t.local`,
  username: `user${n}`,
  password: 'Passw0rd!x',
  firstName: 'U',
  paternalSurname: 'T',
});

async function createApp(): Promise<INestApplication> {
  const authService = {
    login: vi.fn().mockRejectedValue(new UnauthorizedException(AUTH_MESSAGES.INVALID_CREDENTIALS)),
    register: vi.fn().mockResolvedValue({ id: 'u1' }),
  };
  const moduleRef = await Test.createTestingModule({
    imports: [ThrottlerModule.forRoot(getAuthThrottlerOptions())],
    controllers: [AuthController],
    providers: [{ provide: AuthService, useValue: authService }],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  return app;
}

describe('Límite de intentos de /auth', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.unstubAllEnvs();
  });

  it('responde 429 con mensaje en español al superar los intentos contra una misma cuenta', async () => {
    vi.stubEnv('AUTH_RATE_LIMIT_ACCOUNT', '3');
    app = await createApp();
    const http = request(app.getHttpServer());

    for (let i = 0; i < 3; i++) {
      await http.post('/auth/login').send(credentials('victima@t.local')).expect(401);
    }
    const blocked = await http.post('/auth/login').send(credentials('victima@t.local'));

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe(AUTH_THROTTLE_MESSAGE);
    expect(blocked.headers['retry-after-account']).toBeDefined();
  });

  it('cuenta el correo sin distinguir mayúsculas ni espacios, para que no se evada cambiándolas', async () => {
    vi.stubEnv('AUTH_RATE_LIMIT_ACCOUNT', '2');
    app = await createApp();
    const http = request(app.getHttpServer());

    await http.post('/auth/login').send(credentials('Victima@T.local'));
    await http.post('/auth/login').send(credentials('  victima@t.local '));
    const res = await http.post('/auth/login').send(credentials('VICTIMA@t.local'));

    expect(res.status).toBe(429);
  });

  it('no bloquea a otra cuenta que comparte la IP', async () => {
    vi.stubEnv('AUTH_RATE_LIMIT_ACCOUNT', '2');
    app = await createApp();
    const http = request(app.getHttpServer());

    await http.post('/auth/login').send(credentials('a@t.local'));
    await http.post('/auth/login').send(credentials('a@t.local'));
    const a = await http.post('/auth/login').send(credentials('a@t.local'));
    const b = await http.post('/auth/login').send(credentials('b@t.local'));

    expect(a.status).toBe(429);
    expect(b.status).toBe(401);
  });

  it('limita por IP el barrido de muchas cuentas distintas', async () => {
    vi.stubEnv('AUTH_RATE_LIMIT_IP', '4');
    app = await createApp();
    const http = request(app.getHttpServer());

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await http.post('/auth/login').send(credentials(`cuenta${i}@t.local`))).status);
    }

    expect(statuses).toEqual([401, 401, 401, 401, 429, 429]);
  });

  it('el registro solo cuenta el límite por IP, no el de cuenta', async () => {
    vi.stubEnv('AUTH_RATE_LIMIT_ACCOUNT', '1');
    vi.stubEnv('AUTH_RATE_LIMIT_IP', '3');
    app = await createApp();
    const http = request(app.getHttpServer());

    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await http.post('/auth/register').send(newUser(i))).status);
    }

    expect(statuses).toEqual([201, 201, 201, 429]);
  });

  it('usa valores por defecto (30 por IP y 8 por cuenta) si las variables son inválidas', () => {
    vi.stubEnv('AUTH_RATE_LIMIT_IP', 'abc');
    vi.stubEnv('AUTH_RATE_LIMIT_ACCOUNT', '-5');
    vi.stubEnv('AUTH_RATE_LIMIT_WINDOW_SECONDS', '0');

    const options = getAuthThrottlerOptions() as { throttlers: { name: string; limit: number; ttl: number }[] };

    expect(options.throttlers.map((t) => [t.name, t.limit, t.ttl])).toEqual([
      ['ip', 30, 60_000],
      ['account', 8, 60_000],
    ]);
  });

  it('emailTracker normaliza el correo y devuelve null si no hay uno válido', () => {
    expect(emailTracker({ body: { email: '  Ana@T.Local ' } })).toBe('ana@t.local');
    expect(emailTracker({ body: {} })).toBeNull();
    expect(emailTracker({ body: { email: 123 } })).toBeNull();
    expect(emailTracker({})).toBeNull();
  });
});
