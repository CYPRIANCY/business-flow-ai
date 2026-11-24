import 'dotenv/config';
import { z } from 'zod';

const emptyStringToUndefined = (value: unknown) => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
};

const booleanFromEnvSchema = z.preprocess(
  (value) => {
    const cleaned = emptyStringToUndefined(value);
    return typeof cleaned === 'string' ? cleaned.trim().toLowerCase() : cleaned;
  },
  z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((val) => val === 'true' || val === '1')
);

const postgresUrlSchema = z
  .string()
  .min(1, 'PostgreSQL URL is required')
  .refine(
    (url) => url.startsWith('postgres://') || url.startsWith('postgresql://'),
    'Must be a valid PostgreSQL connection string (postgres:// or postgresql://)'
  );

export const envSchema = z
  .object({
    NODE_ENV: z.preprocess(
      emptyStringToUndefined,
      z.enum(['development', 'test', 'production']).default('development')
    ),
    PORT: z.preprocess(
      emptyStringToUndefined,
      z.coerce.number().int().min(1).max(65535).default(3000)
    ),
    APP_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().url('APP_URL must be a valid URL').optional()
    ),
    DATABASE_URL: postgresUrlSchema,
    TEST_DATABASE_URL: z.preprocess(emptyStringToUndefined, postgresUrlSchema.optional()),
    SESSION_SECRET: z
      .string()
      .min(32, 'SESSION_SECRET must be at least 32 characters for secure session signing'),
    COOKIE_SECURE: booleanFromEnvSchema,
    COOKIE_SAME_SITE: z.preprocess(
      (value) => {
        const cleaned = emptyStringToUndefined(value);
        return typeof cleaned === 'string' ? cleaned.trim().toLowerCase() : cleaned;
      },
      z.enum(['lax', 'none']).default('lax')
    ),
    RESEND_API_KEY: z.preprocess(emptyStringToUndefined, z.string().min(1).optional()),
    EMAIL_FROM: z.preprocess(emptyStringToUndefined, z.string().min(3).optional()),
    EMAIL_REPLY_TO: z.preprocess(emptyStringToUndefined, z.string().email().optional()),
  })
  .superRefine((data, ctx) => {
    if (data.COOKIE_SAME_SITE === 'none' && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SAME_SITE'],
        message: 'COOKIE_SAME_SITE=none requires COOKIE_SECURE=true',
      });
    }

    if (data.NODE_ENV === 'production') {
      if (!data.COOKIE_SECURE) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE=true is required in production',
        });
      }

      if (!data.APP_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['APP_URL'],
          message: 'APP_URL is required in production',
        });
      } else if (!data.APP_URL.startsWith('https://')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['APP_URL'],
          message: 'APP_URL must use https:// in production',
        });
      }
    }
  })
  .transform((data) => ({
    ...data,
    APP_URL: data.APP_URL ?? 'http://localhost:3000',
  }));

export type AppEnv = z.infer<typeof envSchema>;

export function validateStartupEnv(rawEnv: NodeJS.ProcessEnv = process.env): AppEnv | null {
  if (rawEnv.NODE_ENV === 'production') {
    return parseEnv(rawEnv);
  }
  return null;
}

export function parseEnv(rawEnv: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return result.data;
}

export function getAuthCookieConfig(rawEnv: NodeJS.ProcessEnv = process.env) {
  const secure =
    typeof rawEnv.COOKIE_SECURE === 'string' &&
    ['true', '1'].includes(rawEnv.COOKIE_SECURE.trim().toLowerCase());
  const rawSameSite = rawEnv.COOKIE_SAME_SITE?.trim().toLowerCase();
  const sameSite: 'lax' | 'none' =
    rawSameSite === 'none' && secure ? 'none' : 'lax';

  return {
    cookieName: 'bf_session',
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAgeMs: 7 * 24 * 60 * 60 * 1000,
  };
}

export function getSessionSecret(rawEnv: NodeJS.ProcessEnv = process.env): string {
  const secret = rawEnv.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      'SESSION_SECRET must be configured with at least 32 characters before using authentication.'
    );
  }
  return secret;
}

export function getOptionalRuntimeEnv(rawEnv: NodeJS.ProcessEnv = process.env) {
  return {
    nodeEnv: (rawEnv.NODE_ENV as 'development' | 'test' | 'production' | undefined) ?? 'development',
    port: Number(rawEnv.PORT ?? 3000),
    appUrl: rawEnv.APP_URL ?? 'http://localhost:3000',
    hasDatabaseUrl: Boolean(rawEnv.DATABASE_URL?.trim()),
    hasSessionSecret: Boolean(rawEnv.SESSION_SECRET && rawEnv.SESSION_SECRET.length >= 32),
    hasEmailProvider: Boolean(rawEnv.RESEND_API_KEY?.trim() && rawEnv.EMAIL_FROM?.trim()),
  };
}
