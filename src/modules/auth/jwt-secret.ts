const DEV_FALLBACK_SECRET = 'dev_jwt_secret_change_in_production_key_12345';

/**
 * Secreto para firmar y verificar JWT. En producción es obligatorio;
 * fuera de producción se usa un valor de desarrollo.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable is required in production');
  }
  return DEV_FALLBACK_SECRET;
}
