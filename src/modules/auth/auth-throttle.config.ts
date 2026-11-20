import type { ThrottlerModuleOptions } from '@nestjs/throttler';

export const AUTH_THROTTLE_MESSAGE =
  'Demasiados intentos. Espera un momento e inténtalo de nuevo.';

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function emailTracker(req: Record<string, any>): string | null {
  const email: unknown = req.body?.email;
  return typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null;
}

export function getAuthThrottlerOptions(): ThrottlerModuleOptions {
  const ttl = positiveInt(process.env.AUTH_RATE_LIMIT_WINDOW_SECONDS, 60) * 1000;
  return {
    errorMessage: AUTH_THROTTLE_MESSAGE,
    throttlers: [
      { name: 'ip', ttl, limit: positiveInt(process.env.AUTH_RATE_LIMIT_IP, 30) },
      {
        name: 'account',
        ttl,
        limit: positiveInt(process.env.AUTH_RATE_LIMIT_ACCOUNT, 8),
        getTracker: (req) => emailTracker(req) ?? String(req.ip),
      },
    ],
  };
}
