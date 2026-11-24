import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __businessflowPrisma__: PrismaClient | undefined;
}

export function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

export const prisma: PrismaClient =
  globalThis.__businessflowPrisma__ ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__businessflowPrisma__ = prisma;
}

export interface SafeDatabaseMetadata {
  configured: boolean;
  validUrlFormat: boolean;
  startsWithPostgres?: boolean;
  hasSurroundingQuotes?: boolean;
  hasEnvKeyPrefix?: boolean;
  hasSquareBrackets?: boolean;
  port?: string;
  isSupabasePooler?: boolean;
  isSupabaseDirect?: boolean;
  sslMode?: string;
}

export interface DatabaseCheckResult {
  connected: boolean;
  metadata: SafeDatabaseMetadata;
  errorCode?: string;
  errorCategory?: string;
}

function inspectDatabaseUrlSafely(rawUrl: string | undefined): SafeDatabaseMetadata {
  if (!rawUrl || !rawUrl.trim()) {
    return { configured: false, validUrlFormat: false };
  }

  const trimmed = rawUrl.trim();
  const startsWithPostgres =
    trimmed.startsWith('postgresql://') || trimmed.startsWith('postgres://');
  const hasSurroundingQuotes =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"));
  const hasEnvKeyPrefix = trimmed.startsWith('DATABASE_URL=');
  const hasSquareBrackets = trimmed.includes('[') || trimmed.includes(']');

  try {
    const parsed = new URL(trimmed);
    const isPostgres = parsed.protocol === 'postgresql:' || parsed.protocol === 'postgres:';
    return {
      configured: true,
      validUrlFormat: isPostgres,
      startsWithPostgres,
      hasSurroundingQuotes,
      hasEnvKeyPrefix,
      hasSquareBrackets,
      port: parsed.port || '5432',
      isSupabasePooler: parsed.hostname.endsWith('.pooler.supabase.com'),
      isSupabaseDirect: parsed.hostname.endsWith('.supabase.co'),
      sslMode: parsed.searchParams.get('sslmode') ?? 'unset',
    };
  } catch {
    return {
      configured: true,
      validUrlFormat: false,
      startsWithPostgres,
      hasSurroundingQuotes,
      hasEnvKeyPrefix,
      hasSquareBrackets,
    };
  }
}

function classifySafeDatabaseError(err: unknown): { errorCode?: string; errorCategory: string } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
      ? err.code
      : undefined;
  const rawMessage = err instanceof Error ? err.message : '';
  const lower = rawMessage.toLowerCase();

  if (code === 'P1000' || lower.includes('password authentication failed')) {
    return { errorCode: code ?? 'P1000', errorCategory: 'AUTHENTICATION_FAILED' };
  }
  if (lower.includes('tenant or user not found')) {
    return { errorCode: code ?? 'POOLER_USER_INVALID', errorCategory: 'TENANT_OR_USER_NOT_FOUND' };
  }
  if (code === 'P1001' || lower.includes("can't reach database server")) {
    return { errorCode: code ?? 'P1001', errorCategory: 'UNREACHABLE_DATABASE_SERVER' };
  }
  if (code === 'P1002' || lower.includes('timed out')) {
    return { errorCode: code ?? 'P1002', errorCategory: 'CONNECTION_TIMEOUT' };
  }
  if (code === 'P1011' || lower.includes('ssl') || lower.includes('tls') || lower.includes('certificate')) {
    return { errorCode: code ?? 'P1011', errorCategory: 'TLS_SSL_ERROR' };
  }
  if (code === 'P1012' || code === 'P1013' || lower.includes('invalid') && lower.includes('string')) {
    return { errorCode: code ?? 'P1013', errorCategory: 'INVALID_CONNECTION_STRING' };
  }
  if (lower.includes('enotfound') || lower.includes('eai_again')) {
    return { errorCode: 'DNS_ERROR', errorCategory: 'DNS_RESOLUTION_FAILED' };
  }
  if (lower.includes('econnrefused')) {
    return { errorCode: 'ECONNREFUSED', errorCategory: 'CONNECTION_REFUSED' };
  }
  if (lower.includes('enetunreach') || lower.includes('ehostunreach')) {
    return { errorCode: 'ENETUNREACH', errorCategory: 'NETWORK_UNREACHABLE_OR_IPV6' };
  }

  return { errorCode: code, errorCategory: 'DATABASE_CONNECTION_ERROR' };
}

export async function checkDatabaseConnection(): Promise<DatabaseCheckResult> {
  const metadata = inspectDatabaseUrlSafely(process.env.DATABASE_URL);
  if (!metadata.configured) {
    return {
      connected: false,
      metadata,
      errorCategory: 'DATABASE_URL_NOT_CONFIGURED',
    };
  }
  if (!metadata.validUrlFormat) {
    return {
      connected: false,
      metadata,
      errorCategory: 'INVALID_CONNECTION_STRING',
    };
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    return { connected: true, metadata };
  } catch (err) {
    const classified = classifySafeDatabaseError(err);
    return {
      connected: false,
      metadata,
      errorCode: classified.errorCode,
      errorCategory: classified.errorCategory,
    };
  }
}
