import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applySecurity, parseCorsOrigins, parseTrustProxy } from './security.js';

@Controller('ping')
class PingController {
  @Get()
  ping(): { ok: boolean } {
    return { ok: true };
  }
}

@Module({ controllers: [PingController] })
class PingModule {}

async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(PingModule, { logger: false });
  applySecurity(app);
  await app.init();
  return app;
}

describe('applySecurity', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.unstubAllEnvs();
  });

  it('agrega las cabeceras de seguridad de helmet y no revela Express', async () => {
    app = await createApp();

    const res = await request(app.getHttpServer()).get('/ping').expect(200);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['strict-transport-security']).toContain('max-age=');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('permite leer la respuesta desde otro origen (CORP cross-origin) y acepta cualquier origen sin CORS_ORIGINS', async () => {
    app = await createApp();

    const res = await request(app.getHttpServer())
      .get('/ping')
      .set('Origin', 'http://localhost:4200')
      .expect(200);

    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:4200');
  });

  it('con CORS_ORIGINS solo refleja los orígenes de la lista', async () => {
    vi.stubEnv('CORS_ORIGINS', 'https://gamijira.ejemplo.com, http://localhost:4200');
    app = await createApp();
    const http = request(app.getHttpServer());

    const allowed = await http.get('/ping').set('Origin', 'https://gamijira.ejemplo.com');
    const denied = await http.get('/ping').set('Origin', 'https://malicioso.example');

    expect(allowed.headers['access-control-allow-origin']).toBe('https://gamijira.ejemplo.com');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('responde el preflight de CORS con los métodos permitidos', async () => {
    app = await createApp();

    const res = await request(app.getHttpServer())
      .options('/ping')
      .set('Origin', 'http://localhost:4200')
      .set('Access-Control-Request-Method', 'PATCH')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
  });

  it('con TRUST_PROXY usa la IP real del cliente (X-Forwarded-For)', async () => {
    vi.stubEnv('TRUST_PROXY', '1');
    app = await createApp();

    expect(app.getHttpAdapter().getInstance().get('trust proxy')).toBe(1);
  });
});

describe('parsers de entorno', () => {
  it('parseTrustProxy interpreta true, false, números y subredes', () => {
    expect(parseTrustProxy(undefined)).toBeUndefined();
    expect(parseTrustProxy('  ')).toBeUndefined();
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('2')).toBe(2);
    expect(parseTrustProxy('loopback')).toBe('loopback');
  });

  it('parseCorsOrigins devuelve la lista limpia o true si no hay', () => {
    expect(parseCorsOrigins(undefined)).toBe(true);
    expect(parseCorsOrigins(' , ')).toBe(true);
    expect(parseCorsOrigins('https://a.com, https://b.com')).toEqual(['https://a.com', 'https://b.com']);
  });
});
