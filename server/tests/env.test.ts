import { describe, expect, it } from 'vitest';
import { getAuthCookieConfig, parseEnv, validateStartupEnv } from '../src/config/env.js';

const validSecret = 'a-very-secure-session-secret-that-is-32-chars-long';
const validDbUrl = 'postgresql://postgres.proj:pass@aws-0-eu-west-1.pooler.supabase.com:5432/postgres';

describe('Environment configuration validation', () => {
  it('parses a valid PostgreSQL environment configuration', () => {
    const parsed = parseEnv({
      NODE_ENV: 'test',
      PORT: '3000',
      APP_URL: 'https://app.businessflow.ng',
      DATABASE_URL: validDbUrl,
      SESSION_SECRET: validSecret,
      COOKIE_SECURE: 'true',
    });

    expect(parsed.NODE_ENV).toBe('test');
    expect(parsed.PORT).toBe(3000);
    expect(parsed.COOKIE_SECURE).toBe(true);
    expect(parsed.TEST_DATABASE_URL).toBeUndefined();
  });

  it('normalizes empty TEST_DATABASE_URL and interprets COOKIE_SECURE false accurately in development', () => {
    const parsed = parseEnv({
      NODE_ENV: 'development',
      DATABASE_URL: validDbUrl,
      TEST_DATABASE_URL: '   ',
      SESSION_SECRET: validSecret,
      COOKIE_SECURE: 'false',
    });

    expect(parsed.TEST_DATABASE_URL).toBeUndefined();
    expect(parsed.COOKIE_SECURE).toBe(false);
    expect(parsed.COOKIE_SAME_SITE).toBe('lax');

    const devCookie = getAuthCookieConfig({
      NODE_ENV: 'development',
      COOKIE_SECURE: 'false',
    });
    expect(devCookie.httpOnly).toBe(true);
    expect(devCookie.secure).toBe(false);
    expect(devCookie.sameSite).toBe('lax');
  });

  it('rejects non-PostgreSQL DATABASE_URL values', () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: 'mysql://user:pass@localhost:3306/db',
        SESSION_SECRET: validSecret,
      })
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects SESSION_SECRET shorter than 32 characters', () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: validDbUrl,
        SESSION_SECRET: 'too-short',
      })
    ).toThrow(/SESSION_SECRET/);
  });

  it('requires COOKIE_SECURE=true when COOKIE_SAME_SITE=none', () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: validDbUrl,
        SESSION_SECRET: validSecret,
        COOKIE_SECURE: 'false',
        COOKIE_SAME_SITE: 'none',
      })
    ).toThrow(/COOKIE_SAME_SITE/);

    const validNone = parseEnv({
      DATABASE_URL: validDbUrl,
      SESSION_SECRET: validSecret,
      COOKIE_SECURE: 'true',
      COOKIE_SAME_SITE: 'none',
    });
    expect(validNone.COOKIE_SAME_SITE).toBe('none');
  });

  it('validates required production startup configuration and rejects missing or insecure cookie/app settings', () => {
    // Missing SESSION_SECRET in production throws
    expect(() =>
      validateStartupEnv({
        NODE_ENV: 'production',
        APP_URL: 'https://app.businessflow.ng',
        DATABASE_URL: validDbUrl,
        COOKIE_SECURE: 'true',
      })
    ).toThrow(/SESSION_SECRET/);

    // Missing DATABASE_URL in production throws
    expect(() =>
      validateStartupEnv({
        NODE_ENV: 'production',
        APP_URL: 'https://app.businessflow.ng',
        SESSION_SECRET: validSecret,
        COOKIE_SECURE: 'true',
      })
    ).toThrow(/DATABASE_URL/);

    // Missing APP_URL in production throws
    expect(() =>
      validateStartupEnv({
        NODE_ENV: 'production',
        DATABASE_URL: validDbUrl,
        SESSION_SECRET: validSecret,
        COOKIE_SECURE: 'true',
      })
    ).toThrow(/APP_URL/);

    // Non-HTTPS APP_URL in production throws
    expect(() =>
      validateStartupEnv({
        NODE_ENV: 'production',
        APP_URL: 'http://app.businessflow.ng',
        DATABASE_URL: validDbUrl,
        SESSION_SECRET: validSecret,
        COOKIE_SECURE: 'true',
      })
    ).toThrow(/https:\/\//);

    // Production with COOKIE_SECURE=false throws
    expect(() =>
      validateStartupEnv({
        NODE_ENV: 'production',
        APP_URL: 'https://app.businessflow.ng',
        DATABASE_URL: validDbUrl,
        SESSION_SECRET: validSecret,
        COOKIE_SECURE: 'false',
      })
    ).toThrow(/COOKIE_SECURE/);

    // Production with COOKIE_SECURE missing throws
    expect(() =>
      validateStartupEnv({
        NODE_ENV: 'production',
        APP_URL: 'https://app.businessflow.ng',
        DATABASE_URL: validDbUrl,
        SESSION_SECRET: validSecret,
      })
    ).toThrow(/COOKIE_SECURE/);

    // Incompatible COOKIE_SAME_SITE=none with COOKIE_SECURE=false throws in production
    expect(() =>
      validateStartupEnv({
        NODE_ENV: 'production',
        APP_URL: 'https://app.businessflow.ng',
        DATABASE_URL: validDbUrl,
        SESSION_SECRET: validSecret,
        COOKIE_SECURE: 'false',
        COOKIE_SAME_SITE: 'none',
      })
    ).toThrow(/COOKIE_SAME_SITE/);

    // Valid production config passes with COOKIE_SECURE=true and defaults SameSite=Lax
    const prod = validateStartupEnv({
      NODE_ENV: 'production',
      APP_URL: 'https://app.businessflow.ng',
      DATABASE_URL: validDbUrl,
      SESSION_SECRET: validSecret,
      COOKIE_SECURE: 'true',
    });
    expect(prod?.NODE_ENV).toBe('production');
    expect(prod?.APP_URL).toBe('https://app.businessflow.ng');
    expect(prod?.COOKIE_SECURE).toBe(true);
    expect(prod?.COOKIE_SAME_SITE).toBe('lax');

    const prodCookie = getAuthCookieConfig({
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
    });
    expect(prodCookie).toMatchObject({
      cookieName: 'bf_session',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });

    // Local development startup preserves non-blocking behavior without COOKIE_SECURE
    expect(validateStartupEnv({ NODE_ENV: 'development' })).toBeNull();
  });
});

