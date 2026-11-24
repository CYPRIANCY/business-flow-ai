import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '../types/auth';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    message: string,
    status: number,
    code = 'REQUEST_FAILED',
    details?: Record<string, string[]>
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiRequestOptions extends RequestInit {
  skipUnauthorizedHandler?: boolean;
}

export type QueryParamValue = string | number | boolean | null | undefined;

let unauthorizedSessionHandler: (() => void) | null = null;

export function setUnauthorizedSessionHandler(handler: (() => void) | null): () => void {
  unauthorizedSessionHandler = handler;
  return () => {
    if (unauthorizedSessionHandler === handler) {
      unauthorizedSessionHandler = null;
    }
  };
}

function isAuthEndpointPath(path: string): boolean {
  try {
    const pathname = new URL(path, 'http://localhost').pathname;
    return pathname === '/api/v1/auth' || pathname.startsWith('/api/v1/auth/');
  } catch {
    return path.startsWith('/api/v1/auth/');
  }
}

export function buildQueryString(params: Record<string, QueryParamValue>): string {
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    searchParams.set(key, String(value));
  }

  const serialized = searchParams.toString();
  return serialized ? `?${serialized}` : '';
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { skipUnauthorizedHandler = false, ...init } = options;
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');

  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiClientError(
      'Unable to reach the server. Please check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  let parsed: ApiSuccessEnvelope<T> | ApiErrorEnvelope | null = null;
  try {
    parsed = (await response.json()) as ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  } catch {
    parsed = null;
  }

  if (
    response.status === 401 &&
    !skipUnauthorizedHandler &&
    !isAuthEndpointPath(path) &&
    unauthorizedSessionHandler
  ) {
    unauthorizedSessionHandler();
  }

  if (!response.ok || !parsed || !parsed.success) {
    const errorBody = parsed && !parsed.success ? parsed.error : undefined;
    throw new ApiClientError(
      errorBody?.message || 'An unexpected error occurred. Please try again.',
      response.status,
      errorBody?.code || 'REQUEST_FAILED',
      errorBody?.details
    );
  }

  return parsed.data;
}
