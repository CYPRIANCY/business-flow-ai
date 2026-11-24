import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('Express API foundation & health endpoints', () => {
  const app = createApp();

  it('GET /api/v1/health returns service status and security headers without rate-limit blocking', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.service).toBe('businessflow-ai');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['ratelimit-limit']).toBeUndefined();
  });

  it('GET /api/v1/unknown-route returns structured 404 JSON error', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'The requested API endpoint does not exist.',
      },
    });
  });

  it('GET /api/non-v1-route returns structured 404 JSON error instead of SPA HTML', async () => {
    const response = await request(app).get('/api/typo-endpoint');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('GET /api/v1/health/db reports 503 cleanly when DATABASE_URL is absent', async () => {
    const originalUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    const response = await request(app).get('/api/v1/health/db');

    if (originalUrl !== undefined) {
      process.env.DATABASE_URL = originalUrl;
    }

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('DATABASE_UNAVAILABLE');
  });

  it('enables strict production Content-Security-Policy without unsafe-eval or wildcards while keeping other Helmet headers', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const prodApp = createApp();
    const response = await request(prodApp).get('/api/v1/health');
    process.env.NODE_ENV = originalNodeEnv;

    expect(response.status).toBe(200);
    const csp = response.headers['content-security-policy'];
    expect(csp).toBeDefined();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain(' *');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('keeps Content-Security-Policy disabled in non-production for Vite dev compatibility while keeping other Helmet headers', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const devApp = createApp();
    const response = await request(devApp).get('/api/v1/health');
    process.env.NODE_ENV = originalNodeEnv;

    expect(response.status).toBe(200);
    expect(response.headers['content-security-policy']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });
});

