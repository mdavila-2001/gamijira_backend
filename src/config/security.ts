import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

export function parseTrustProxy(value: string | undefined): boolean | number | string | undefined {
  const raw = value?.trim();
  if (!raw) {
    return undefined;
  }
  if (raw === 'true') {
    return true;
  }
  if (raw === 'false') {
    return false;
  }
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

export function parseCorsOrigins(value: string | undefined): string[] | true {
  const origins = value
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins?.length ? origins : true;
}

export function applySecurity(app: NestExpressApplication): void {
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
  if (trustProxy !== undefined) {
    app.set('trust proxy', trustProxy);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.enableCors({
    origin: parseCorsOrigins(process.env.CORS_ORIGINS),
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  });
}
