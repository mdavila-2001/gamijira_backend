import { afterEach, describe, expect, it } from 'vitest';
import { getJwtSecret } from './jwt-secret.js';

describe('getJwtSecret', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('returns JWT_SECRET when defined', () => {
    process.env.JWT_SECRET = 'real-secret';
    process.env.NODE_ENV = 'production';
    expect(getJwtSecret()).toBe('real-secret');
  });

  it('falls back to a development secret outside production', () => {
    delete process.env.JWT_SECRET;
    process.env.NODE_ENV = 'development';
    expect(getJwtSecret()).toContain('dev_jwt_secret');
  });

  it('throws in production when JWT_SECRET is missing', () => {
    delete process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    expect(() => getJwtSecret()).toThrow('JWT_SECRET');
  });
});
