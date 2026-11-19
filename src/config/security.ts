import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

/** Interpreta TRUST_PROXY: "true", un número de saltos (p. ej. "1") o una lista de subredes. */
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

/** Orígenes permitidos por CORS: la lista de CORS_ORIGINS, o `true` (todos) si no se define. */
export function parseCorsOrigins(value: string | undefined): string[] | true {
  const origins = value
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins?.length ? origins : true;
}

/**
 * Seguridad HTTP de la aplicación: cabeceras con helmet, CORS y proxy de
 * confianza (necesario tras un proxy inverso para que los límites de
 * intentos usen la IP real del cliente y no la del proxy).
 */
export function applySecurity(app: NestExpressApplication): void {
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
  if (trustProxy !== undefined) {
    app.set('trust proxy', trustProxy);
  }

  app.use(
    helmet({
      // El frontend vive en otro origen: CORS decide quién puede leer las respuestas.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.enableCors({
    origin: parseCorsOrigins(process.env.CORS_ORIGINS),
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  });
}
