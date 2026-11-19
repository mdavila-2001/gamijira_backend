import type { ThrottlerModuleOptions } from '@nestjs/throttler';

export const AUTH_THROTTLE_MESSAGE =
  'Demasiados intentos. Espera un momento e inténtalo de nuevo.';

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** Correo del intento de login, normalizado como lo hace LoginDto; null si no hay. */
export function emailTracker(req: Record<string, any>): string | null {
  const email: unknown = req.body?.email;
  return typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null;
}

/**
 * Límites de intentos de /auth (login y registro):
 * - `ip`: por dirección IP, frena el barrido de muchas cuentas y el registro masivo.
 * - `account`: por correo, frena la fuerza bruta contra una sola cuenta sin
 *   bloquear a otras personas que comparten la misma IP.
 *
 * Variables: AUTH_RATE_LIMIT_IP (30), AUTH_RATE_LIMIT_ACCOUNT (8) y
 * AUTH_RATE_LIMIT_WINDOW_SECONDS (60).
 */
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
        // Sin correo en el cuerpo se cuenta por IP, así no se esquiva con peticiones vacías.
        getTracker: (req) => emailTracker(req) ?? String(req.ip),
      },
    ],
  };
}
