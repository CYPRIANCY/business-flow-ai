import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { apiRequest, buildQueryString } from '../../api/client';
import { crmKeys } from '../../api/queryKeys';
import { ThemeProvider } from '../theme/ThemeContext';
import { AUTH_ME_QUERY_KEY, AuthProvider } from './AuthContext';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleSession = {
  user: {
    id: 'usr_1',
    name: 'Adaeze Okafor',
    email: 'adaeze@lagospulse.ng',
    emailVerified: true,
    emailVerifiedAt: '2026-11-19T12:00:00.000Z',
    welcomeEmailStatus: 'SENT',
    createdAt: '2026-11-19T11:55:00.000Z',
  },
  workspace: {
    id: 'biz_1',
    name: 'Lagos Pulse Studio',
    defaultCurrency: 'NGN',
    timezone: 'Africa/Lagos',
    role: 'OWNER',
    createdAt: '2026-11-19T11:55:00.000Z',
  },
};

function renderWithQueryClient(initialPath: string) {
  const queryClient = createAppQueryClient();
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
  return { ...result, queryClient };
}

describe('Session expiration, auth exclusions, and CRM query cache cleanup', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('builds clean query strings ignoring null, undefined, and empty strings', () => {
    expect(
      buildQueryString({
        page: 1,
        search: 'lagos',
        archived: false,
        empty: '',
        none: null,
        missing: undefined,
      })
    ).toBe('?page=1&search=lagos&archived=false');
    expect(buildQueryString({ search: '' })).toBe('');
  });

  it('clears CRM query cache and redirects to /login on protected CRM 401 without looping on concurrent 401s', async () => {
    let sessionExpired = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url.startsWith('/api/v1/customers') || url.startsWith('/api/v1/enquiries')) {
        if (!sessionExpired && url.startsWith('/api/v1/customers')) {
          return jsonResponse(
            {
              success: true,
              data: {
                items: [],
                meta: {
                  page: 1,
                  pageSize: 20,
                  total: 0,
                  totalPages: 0,
                  hasNextPage: false,
                  hasPreviousPage: false,
                },
              },
            },
            200
          );
        }
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Session expired.' } },
          401
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const { queryClient } = renderWithQueryClient('/workspace/customers');

    expect(
      await screen.findByRole('heading', { level: 1, name: /^customers$/i })
    ).toBeInTheDocument();

    queryClient.setQueryData(crmKeys.customers.list({ page: 1 }), { items: [{ id: 'cust_1' }] });
    queryClient.setQueryData(crmKeys.dashboard, { summary: true });
    expect(queryClient.getQueryData(crmKeys.customers.list({ page: 1 }))).toBeDefined();

    sessionExpired = true;

    // Fire two concurrent protected CRM requests that both return 401
    await act(async () => {
      await Promise.allSettled([
        apiRequest('/api/v1/customers?page=1'),
        apiRequest('/api/v1/enquiries?page=1'),
      ]);
    });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /sign in to your workspace/i })
      ).toBeInTheDocument();
    });

    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeNull();
    expect(queryClient.getQueryData(crmKeys.customers.list({ page: 1 }))).toBeUndefined();
    expect(queryClient.getQueryData(crmKeys.dashboard)).toBeUndefined();
    expect(queryClient.getQueryCache().findAll({ queryKey: crmKeys.all })).toHaveLength(0);
  });

  it('does NOT trigger session expiration redirect on /api/v1/auth/login 401 or skipUnauthorizedHandler requests', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' } },
          401
        );
      }
      if (url === '/api/v1/auth/login') {
        return jsonResponse(
          {
            success: false,
            error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
          },
          401
        );
      }
      if (url === '/api/v1/customers/probe') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Unauthorized probe.' } },
          401
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const { queryClient } = renderWithQueryClient('/login');

    fireEvent.change(await screen.findByLabelText(/work email address/i), {
      target: { value: 'adaeze@lagospulse.ng' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'WrongPassword1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument();

    // Also verify skipUnauthorizedHandler leaves cached authenticated state untouched if used
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, sampleSession);
    await expect(
      apiRequest('/api/v1/customers/probe', { skipUnauthorizedHandler: true })
    ).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toEqual(sampleSession);
  });

  it('clears CRM query cache cleanly on explicit logout', async () => {
    let authenticated = true;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return authenticated
          ? jsonResponse({ success: true, data: sampleSession }, 200)
          : jsonResponse(
              { success: false, error: { code: 'UNAUTHORIZED', message: 'Required.' } },
              401
            );
      }
      if (url === '/api/v1/auth/logout') {
        authenticated = false;
        return jsonResponse({ success: true, data: { loggedOut: true } }, 200);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const { queryClient } = renderWithQueryClient('/workspace');

    expect(
      await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })
    ).toBeInTheDocument();

    queryClient.setQueryData(crmKeys.customers.detail('cust_1'), { id: 'cust_1', name: 'Acme' });
    expect(queryClient.getQueryData(crmKeys.customers.detail('cust_1'))).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /sign in to your workspace/i })
      ).toBeInTheDocument();
    });

    expect(queryClient.getQueryCache().findAll({ queryKey: crmKeys.all })).toHaveLength(0);
  });
});
