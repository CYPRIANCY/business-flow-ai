import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { BrowserRouter, MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { crmKeys } from '../../api/queryKeys';
import { ThemeProvider } from '../theme/ThemeContext';
import { AUTH_ME_QUERY_KEY, AuthProvider } from './AuthContext';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{`${location.pathname}${location.search}`}</div>;
}

function renderAppAt(initialPath: string) {
  const queryClient = createAppQueryClient();
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <AppRoutes />
            <LocationProbe />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
  return { ...result, queryClient };
}

function renderWithBrowserRouterAt(initialPath: string) {
  window.history.replaceState(null, '', initialPath);
  const queryClient = createAppQueryClient();
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
            <LocationProbe />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
  return { ...result, queryClient };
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

describe('Milestone 2 Frontend Authentication Experience', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders /register initially, validates empty/invalid inputs and UTF-8 byte limits, toggles password visibility, and submits cleanly', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/register') {
        return jsonResponse(
          {
            success: true,
            data: {
              message:
                'Your registration request has been received. If this email address is eligible for a new account, you will receive instructions to verify it. If you already have an account, please sign in or request a new verification email.',
              requiresEmailVerification: true,
            },
          },
          202
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt('/');

    expect(
      await screen.findByRole('heading', { name: /create your agency workspace/i })
    ).toBeInTheDocument();

    // 1. Empty submit triggers client validation without hitting POST /register
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/full name must be at least 2 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/please enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/v1/auth/register', expect.anything());

    // 2. Password visibility toggle switches input type and enforces >72 UTF-8 bytes
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput.type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: /hide password/i }));
    expect(passwordInput.type).toBe('password');

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: 'Adaeze Okafor' },
    });
    fireEvent.change(screen.getByLabelText(/business or agency name/i), {
      target: { value: 'Lagos Pulse Studio' },
    });
    fireEvent.change(screen.getByLabelText(/work email address/i), {
      target: { value: 'Adaeze@LagosPulse.ng' },
    });
    fireEvent.change(passwordInput, {
      target: { value: `${'🔒'.repeat(25)}A1` },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/must not exceed 72 utf-8 bytes/i)).toBeInTheDocument();

    // 3. Valid submit sends credentials: 'include' and transitions to delivery-neutral confirmation
    fireEvent.change(passwordInput, { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('heading', { name: /check your email/i })).toBeInTheDocument();
    expect(
      screen.getByText(/your registration request has been received/i)
    ).toBeInTheDocument();

    const registerCall = fetchMock.mock.calls.find(([u]) => u === '/api/v1/auth/register');
    expect(registerCall).toBeDefined();
    expect(registerCall?.[1]?.credentials).toBe('include');
    expect(JSON.parse(String(registerCall?.[1]?.body))).toEqual({
      name: 'Adaeze Okafor',
      email: 'adaeze@lagospulse.ng',
      password: 'Password123',
      businessName: 'Lagos Pulse Studio',
    });
  });

  it('handles login success, invalid credentials, and unverified login with inline resend verification', async () => {
    let loginAttempt = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/login') {
        loginAttempt += 1;
        if (loginAttempt === 1) {
          return jsonResponse(
            { success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } },
            401
          );
        }
        if (loginAttempt === 2) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: 'EMAIL_NOT_VERIFIED',
                message: 'Please verify your email address before signing in.',
              },
            },
            403
          );
        }
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url === '/api/v1/auth/resend-verification') {
        return jsonResponse(
          {
            success: true,
            data: {
              message:
                'If an unverified account exists for that email address, a verification link has been sent.',
            },
          },
          200
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt('/login');

    fireEvent.change(await screen.findByLabelText(/work email address/i), {
      target: { value: 'adaeze@lagospulse.ng' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'WrongPass1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument();

    // Unverified login triggers clear guidance + working resend verification button
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByText(/email verification required/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }));
    expect(
      await screen.findByText(/if an unverified account exists for that email address/i)
    ).toBeInTheDocument();

    // Verified login redirects to protected workspace shell
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })).toBeInTheDocument();
    expect(screen.getAllByText(/lagos pulse studio/i).length).toBeGreaterThan(0);
  });

  it('handles resend verification feedback on /verify-pending safely', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/resend-verification') {
        return jsonResponse(
          {
            success: true,
            data: {
              message:
                'If an unverified account exists for that email address, a verification link has been sent.',
            },
          },
          200
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt('/verify-pending');

    fireEvent.change(await screen.findByLabelText(/request a new verification link/i), {
      target: { value: 'anyone@agency.ng' },
    });
    fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }));

    expect(
      await screen.findByText(/if an unverified account exists for that email address/i)
    ).toBeInTheDocument();
  });

  it('verifies token cleanly on /verify-email and handles expired or invalid tokens', async () => {
    const validToken = 'valid_verification_token_1234567890';
    const expiredToken = 'expired_verification_token_12345678';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === `/api/v1/auth/verify-email?token=${validToken}`) {
        return jsonResponse(
          {
            success: true,
            data: {
              verified: true,
              emailVerifiedAt: '2026-11-19T12:00:00.000Z',
            },
          },
          200
        );
      }
      if (url === `/api/v1/auth/verify-email?token=${expiredToken}`) {
        return jsonResponse(
          {
            success: false,
            error: {
              code: 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN',
              message: 'Verification link is invalid, expired, or has already been used.',
            },
          },
          400
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const { unmount } = renderAppAt(`/verify-email?token=${validToken}`);
    expect(await screen.findByRole('heading', { name: /email verified successfully/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login');
    unmount();

    renderAppAt(`/verify-email?token=${expiredToken}`);
    expect(await screen.findByRole('heading', { name: /unable to verify email/i })).toBeInTheDocument();
    expect(
      screen.getByText(/verification link is invalid, expired, or has already been used/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /request new link/i })).toHaveAttribute(
      'href',
      '/verify-pending'
    );
  });

  it('protects /workspace when unauthenticated and logs out cleanly when authenticated', async () => {
    let authenticated = false;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        if (!authenticated) {
          return jsonResponse(
            { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
            401
          );
        }
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url === '/api/v1/auth/logout') {
        authenticated = false;
        return jsonResponse({ success: true, data: { loggedOut: true } }, 200);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    // Unauthenticated access to /workspace redirects to /login
    const firstRender = renderAppAt('/workspace');
    expect(
      await screen.findByRole('heading', { name: /sign in to your workspace/i })
    ).toBeInTheDocument();
    firstRender.unmount();

    // Authenticated access renders workspace and logout returns to /login
    authenticated = true;
    renderAppAt('/workspace');

    expect(await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /sign in to your workspace/i })
      ).toBeInTheDocument();
    });

    const logoutCall = fetchMock.mock.calls.find(([u]) => u === '/api/v1/auth/logout');
    expect(logoutCall?.[1]?.method).toBe('POST');
    expect(logoutCall?.[1]?.credentials).toBe('include');
  });
});

describe('Enhancement B Stage B3: Frontend Forgot Password & Reset Password', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('shows Forgot password? link directly on Login page pointing to /forgot-password', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt('/login');

    const forgotLink = await screen.findByRole('link', { name: /forgot password\?/i });
    expect(forgotLink).toBeInTheDocument();
    expect(forgotLink).toHaveAttribute('href', '/forgot-password');

    fireEvent.click(forgotLink);
    expect(await screen.findByRole('heading', { name: /reset your password/i })).toBeInTheDocument();
  });

  it('validates email, sends normalized forgot-password payload, shows generic confirmation, handles network error, and blocks duplicate submissions', async () => {
    let resolveDeferred!: (value: Response) => void;
    let callCount = 0;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/forgot-password') {
        callCount += 1;
        if (callCount === 1) {
          return new Promise<Response>((resolve) => {
            resolveDeferred = resolve;
          });
        }
        if (callCount === 2) {
          return jsonResponse(
            {
              success: true,
              data: {
                message:
                  'If an account exists for that email address, password reset instructions have been sent.',
              },
            },
            200
          );
        }
        throw new TypeError('Failed to fetch');
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt('/forgot-password');

    expect(await screen.findByRole('heading', { name: /reset your password/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to sign in/i })).toHaveAttribute('href', '/login');

    // Empty / invalid email fails client validation without calling backend
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/v1/auth/forgot-password', expect.anything());

    // Valid submit prevents duplicate submissions while pending
    const emailInput = screen.getByLabelText(/work email address/i);
    fireEvent.change(emailInput, { target: { value: '  Adaeze@LagosPulse.NG ' } });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sending instructions/i })).toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /sending instructions/i }));
    expect(callCount).toBe(1);

    resolveDeferred(
      jsonResponse(
        {
          success: true,
          data: {
            message:
              'If an account exists for that email address, password reset instructions have been sent.',
          },
        },
        200
      )
    );

    expect(
      await screen.findByText(
        /if an account exists for that email address, password reset instructions have been sent/i
      )
    ).toBeInTheDocument();

    const firstCall = fetchMock.mock.calls.find(([u]) => u === '/api/v1/auth/forgot-password');
    expect(firstCall?.[1]?.method).toBe('POST');
    expect(firstCall?.[1]?.credentials).toBe('include');
    expect(firstCall?.[1]?.cache).toBe('no-store');
    expect(JSON.parse(String(firstCall?.[1]?.body))).toEqual({ email: 'adaeze@lagospulse.ng' });

    // Unknown account receives the same non-enumerating confirmation
    fireEvent.change(emailInput, { target: { value: 'unknown@lagospulse.ng' } });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(
      await screen.findByText(
        /if an account exists for that email address, password reset instructions have been sent/i
      )
    ).toBeInTheDocument();

    // Network failure displays clear error state
    fireEvent.change(emailInput, { target: { value: 'network@lagospulse.ng' } });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(
      await screen.findByText(/unable to reach the server\. please check your connection/i)
    ).toBeInTheDocument();
  });

  it('displays useful error when reset token is missing without calling validation API', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt('/reset-password');

    expect(await screen.findByRole('heading', { name: /reset link is missing/i })).toBeInTheDocument();
    expect(screen.getByText(/missing a security token/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /request new link/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/v1/auth/reset-password/validate',
      expect.anything()
    );
  });

  it('scrubs token from visible URL, validates in JSON body, and shows invalid/expired token state cleanly', async () => {
    const expiredToken = 'expired_reset_token_1234567890';
    let resolveValidate!: (res: Response) => void;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/reset-password/validate') {
        return new Promise<Response>((resolve) => {
          resolveValidate = resolve;
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderWithBrowserRouterAt(`/reset-password?token=${expiredToken}`);

    // Token is immediately scrubbed from both browser URL and router location
    await waitFor(() => {
      expect(window.location.search).toBe('');
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/reset-password');
    });
    expect(window.location.href).not.toContain(expiredToken);

    // Loading state displayed while validating
    expect(
      screen.getByRole('heading', { name: /validating your reset link/i })
    ).toBeInTheDocument();

    const validateCall = fetchMock.mock.calls.find(
      ([u]) => u === '/api/v1/auth/reset-password/validate'
    );
    expect(validateCall).toBeDefined();
    expect(validateCall?.[1]?.method).toBe('POST');
    expect(validateCall?.[1]?.credentials).toBe('include');
    expect(validateCall?.[1]?.cache).toBe('no-store');
    expect(JSON.parse(String(validateCall?.[1]?.body))).toEqual({ token: expiredToken });

    resolveValidate(
      jsonResponse(
        {
          success: false,
          error: {
            code: 'INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN',
            message: 'Password reset link is invalid, expired, or has already been used.',
          },
        },
        400
      )
    );

    expect(
      await screen.findByRole('heading', { name: /reset link is invalid or expired/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/password reset link is invalid, expired, or has already been used/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /request new link/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });

  it('enforces password policy and confirm match, resets password, clears auth and CRM caches without calling /logout even when signed in', async () => {
    const validToken = 'valid_reset_token_1234567890';
    let sessionClearedOnServer = false;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        if (sessionClearedOnServer) {
          return jsonResponse(
            { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
            401
          );
        }
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url === '/api/v1/auth/reset-password/validate') {
        return jsonResponse({ success: true, data: { valid: true } }, 200);
      }
      if (url === '/api/v1/auth/reset-password') {
        sessionClearedOnServer = true;
        return jsonResponse(
          {
            success: true,
            data: {
              reset: true,
              message: 'Your password has been reset. Please sign in with your new password.',
            },
          },
          200
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const { queryClient } = renderAppAt(`/reset-password?token=${validToken}`);

    // Wait for authenticated session & CRM cache to be present before reset
    await waitFor(() => {
      expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toEqual(sampleSession);
    });
    queryClient.setQueryData(crmKeys.customers.list({ page: 1 }), { items: [{ id: 'cust_1' }] });
    queryClient.setQueryData(crmKeys.dashboard, { totalCustomers: 1 });

    // Route stays on /reset-password (public route, not redirected to /workspace)
    expect(
      await screen.findByRole('heading', { name: /choose a new password/i })
    ).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/reset-password');

    const newPasswordInput = screen.getByLabelText(/^new password$/i);
    const confirmPasswordInput = screen.getByLabelText(/^confirm new password$/i);

    // 1. Weak password rejected client-side
    fireEvent.change(newPasswordInput, { target: { value: 'short1' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'short1' } });
    fireEvent.click(screen.getByRole('button', { name: /^reset password$/i }));
    expect(
      await screen.findByText(/password must be at least 8 characters long/i)
    ).toBeInTheDocument();

    // 2. >72 UTF-8 bytes rejected client-side
    const tooLongPassword = `${'🔒'.repeat(25)}A1`;
    fireEvent.change(newPasswordInput, { target: { value: tooLongPassword } });
    fireEvent.change(confirmPasswordInput, { target: { value: tooLongPassword } });
    fireEvent.click(screen.getByRole('button', { name: /^reset password$/i }));
    expect(await screen.findByText(/must not exceed 72 utf-8 bytes/i)).toBeInTheDocument();

    // 3. Mismatch rejected client-side
    fireEvent.change(newPasswordInput, { target: { value: 'NewPassword123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'DifferentPass123' } });
    fireEvent.click(screen.getByRole('button', { name: /^reset password$/i }));
    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/v1/auth/reset-password', expect.anything());

    // 4. Valid matching password submits cleanly
    fireEvent.change(confirmPasswordInput, { target: { value: 'NewPassword123' } });
    fireEvent.click(screen.getByRole('button', { name: /^reset password$/i }));

    expect(await screen.findByRole('heading', { name: /password updated/i })).toBeInTheDocument();
    expect(
      screen.getByText(/your password has been reset\. please sign in with your new password/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/login');

    const resetCall = fetchMock.mock.calls.find(([u]) => u === '/api/v1/auth/reset-password');
    expect(resetCall).toBeDefined();
    expect(resetCall?.[1]?.method).toBe('POST');
    expect(resetCall?.[1]?.credentials).toBe('include');
    expect(resetCall?.[1]?.cache).toBe('no-store');
    expect(JSON.parse(String(resetCall?.[1]?.body))).toEqual({
      token: validToken,
      password: 'NewPassword123',
    });

    // Client auth state & CRM query cache cleared without calling /logout
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeNull();
    expect(queryClient.getQueryCache().findAll({ queryKey: crmKeys.all })).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalledWith('/api/v1/auth/logout', expect.anything());
  });

  it('works on /reset-password when visitor is signed out (401 from /auth/me)', async () => {
    const validToken = 'signed_out_reset_token_123456';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/reset-password/validate') {
        return jsonResponse({ success: true, data: { valid: true } }, 200);
      }
      if (url === '/api/v1/auth/reset-password') {
        return jsonResponse(
          {
            success: true,
            data: {
              reset: true,
              message: 'Your password has been reset. Please sign in with your new password.',
            },
          },
          200
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt(`/reset-password?token=${validToken}`);

    expect(
      await screen.findByRole('heading', { name: /choose a new password/i })
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^new password$/i), {
      target: { value: 'FreshPass99' },
    });
    fireEvent.change(screen.getByLabelText(/^confirm new password$/i), {
      target: { value: 'FreshPass99' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^reset password$/i }));

    expect(await screen.findByRole('heading', { name: /password updated/i })).toBeInTheDocument();
  });
});

describe('Enhancement B Stage B4.5: Password Reset UX, Edge Cases & Hardening', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('clears stale confirmation banner when submitting a new forgot-password request', async () => {
    let resolveSecond!: (res: Response) => void;
    let forgotCallCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/forgot-password') {
        forgotCallCount += 1;
        if (forgotCallCount === 1) {
          return jsonResponse(
            {
              success: true,
              data: {
                message:
                  'If an account exists for that email address, password reset instructions have been sent.',
              },
            },
            200
          );
        }
        return new Promise<Response>((resolve) => {
          resolveSecond = resolve;
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt('/forgot-password');

    const emailInput = await screen.findByLabelText(/work email address/i);
    fireEvent.change(emailInput, { target: { value: 'ada@lagospulse.ng' } });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    expect(
      await screen.findByText(
        /if an account exists for that email address, password reset instructions have been sent/i
      )
    ).toBeInTheDocument();

    // Second submission clears the prior confirmation banner immediately while pending
    fireEvent.change(emailInput, { target: { value: 'second@lagospulse.ng' } });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sending instructions/i })).toBeDisabled();
    });
    expect(
      screen.queryByText(
        /if an account exists for that email address, password reset instructions have been sent/i
      )
    ).not.toBeInTheDocument();

    // Error response on second attempt displays alert without stale confirmation banner
    resolveSecond(
      jsonResponse(
        {
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many password reset requests. Please try again later.',
          },
        },
        429
      )
    );

    expect(
      await screen.findByText(/too many password reset requests\. please try again later/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        /if an account exists for that email address, password reset instructions have been sent/i
      )
    ).not.toBeInTheDocument();
  });

  it('redirects signed-in users from /forgot-password to /workspace while keeping /reset-password publicly accessible', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url === '/api/v1/auth/reset-password/validate') {
        return jsonResponse({ success: true, data: { valid: true } }, 200);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const firstRender = renderAppAt('/forgot-password');
    expect(await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/workspace');
    firstRender.unmount();

    renderAppAt('/reset-password?token=valid_public_reset_token_12345');
    expect(await screen.findByRole('heading', { name: /choose a new password/i })).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/reset-password');
  });

  it('rejects truncated or malformed reset tokens client-side without calling validation API', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const shortRender = renderAppAt('/reset-password?token=short_tok');
    expect(
      await screen.findByRole('heading', { name: /reset link is invalid or expired/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/this password reset link is invalid, expired, or has already been used/i)
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/v1/auth/reset-password/validate',
      expect.anything()
    );
    shortRender.unmount();

    renderAppAt('/reset-password?token=bad$token*with_invalid_chars_12345');
    expect(
      await screen.findByRole('heading', { name: /reset link is invalid or expired/i })
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/v1/auth/reset-password/validate',
      expect.anything()
    );
  });

  it('distinguishes recoverable validation errors (network/429/503) and preserves resetToken across Try Again', async () => {
    const preservedToken = 'recoverable_reset_token_1234567890';
    let validateAttempts = 0;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/reset-password/validate') {
        validateAttempts += 1;
        if (validateAttempts === 1) {
          throw new TypeError('Failed to fetch');
        }
        if (validateAttempts === 2) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: 'RATE_LIMIT_EXCEEDED',
                message: 'Too many validation attempts. Please wait a moment.',
              },
            },
            429
          );
        }
        if (validateAttempts === 3) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: 'SERVICE_UNAVAILABLE',
                message: 'Service temporarily unavailable.',
              },
            },
            503
          );
        }
        return jsonResponse({ success: true, data: { valid: true } }, 200);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderWithBrowserRouterAt(`/reset-password?token=${preservedToken}`);

    // 1. Network error -> recoverable error screen with Try Again
    expect(
      await screen.findByRole('heading', { name: /unable to verify reset link/i })
    ).toBeInTheDocument();
    expect(window.location.search).toBe('');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    // 2. 429 rate-limit -> recoverable error screen
    expect(
      await screen.findByText(/too many validation attempts\. please wait a moment/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    // 3. 503 server error -> recoverable error screen
    expect(await screen.findByText(/service temporarily unavailable/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    // 4. Success on retry unlocks the reset form with the preserved token
    expect(await screen.findByRole('heading', { name: /choose a new password/i })).toBeInTheDocument();

    const validateCalls = fetchMock.mock.calls.filter(
      ([u]) => u === '/api/v1/auth/reset-password/validate'
    );
    expect(validateCalls).toHaveLength(4);
    for (const [, init] of validateCalls) {
      expect(JSON.parse(String(init?.body))).toEqual({ token: preservedToken });
    }
  });

  it('deduplicates reset-password validation request under React StrictMode', async () => {
    const validToken = 'strict_mode_reset_token_123456789';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/reset-password/validate') {
        return jsonResponse({ success: true, data: { valid: true } }, 200);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const queryClient = createAppQueryClient();
    render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <MemoryRouter initialEntries={[`/reset-password?token=${validToken}`]}>
                <AppRoutes />
              </MemoryRouter>
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </StrictMode>
    );

    expect(await screen.findByRole('heading', { name: /choose a new password/i })).toBeInTheDocument();
    const validateCalls = fetchMock.mock.calls.filter(
      ([u]) => u === '/api/v1/auth/reset-password/validate'
    );
    expect(validateCalls).toHaveLength(1);
  });

  it('provides distinct visibility toggle labels, requires confirm password, prevents duplicate submits, and surfaces submit-time invalid token recovery link', async () => {
    const validToken = 'submit_edge_reset_token_123456789';
    let resolveSubmit!: (res: Response) => void;
    let submitCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
          401
        );
      }
      if (url === '/api/v1/auth/reset-password/validate') {
        return jsonResponse({ success: true, data: { valid: true } }, 200);
      }
      if (url === '/api/v1/auth/reset-password') {
        submitCount += 1;
        return new Promise<Response>((resolve) => {
          resolveSubmit = resolve;
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderAppAt(`/reset-password?token=${validToken}`);

    expect(await screen.findByRole('heading', { name: /choose a new password/i })).toBeInTheDocument();

    // Distinct visibility toggle aria-labels for New Password and Confirm New Password
    const newPasswordInput = screen.getByLabelText(/^new password$/i) as HTMLInputElement;
    const confirmPasswordInput = screen.getByLabelText(
      /^confirm new password$/i
    ) as HTMLInputElement;

    fireEvent.click(screen.getByRole('button', { name: /^show new password$/i }));
    expect(newPasswordInput.type).toBe('text');
    expect(confirmPasswordInput.type).toBe('password');
    expect(screen.getByRole('button', { name: /^hide new password$/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^show confirm new password$/i }));
    expect(confirmPasswordInput.type).toBe('text');
    expect(screen.getByRole('button', { name: /^hide confirm new password$/i })).toBeInTheDocument();

    // Empty Confirm New Password triggers dedicated validation message
    fireEvent.change(newPasswordInput, { target: { value: 'StrongPass1' } });
    fireEvent.click(screen.getByRole('button', { name: /^reset password$/i }));
    expect(await screen.findByText(/please confirm your new password/i)).toBeInTheDocument();
    expect(submitCount).toBe(0);

    // Valid match submits once and disables button against duplicate clicks
    fireEvent.change(confirmPasswordInput, { target: { value: 'StrongPass1' } });
    fireEvent.click(screen.getByRole('button', { name: /^reset password$/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /resetting password/i })).toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /resetting password/i }));
    expect(submitCount).toBe(1);

    // Submit-time invalid/expired token surfaces alert and recovery link to /forgot-password
    resolveSubmit(
      jsonResponse(
        {
          success: false,
          error: {
            code: 'INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN',
            message: 'Password reset link is invalid, expired, or has already been used.',
          },
        },
        400
      )
    );

    expect(
      await screen.findByText(/password reset link is invalid, expired, or has already been used/i)
    ).toBeInTheDocument();
    const recoveryLink = screen.getByRole('link', { name: /request a new password reset link/i });
    expect(recoveryLink).toHaveAttribute('href', '/forgot-password');
  });

  it('cancels slow in-flight /api/v1/auth/me request on password reset so stale session does not repopulate cache', async () => {
    const validToken = 'cancel_inflight_me_token_12345678';
    let resolveSlowMe!: (res: Response) => void;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return new Promise<Response>((resolve) => {
          resolveSlowMe = resolve;
        });
      }
      if (url === '/api/v1/auth/reset-password/validate') {
        return jsonResponse({ success: true, data: { valid: true } }, 200);
      }
      if (url === '/api/v1/auth/reset-password') {
        return jsonResponse(
          {
            success: true,
            data: {
              reset: true,
              message: 'Your password has been reset. Please sign in with your new password.',
            },
          },
          200
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const { queryClient } = renderAppAt(`/reset-password?token=${validToken}`);

    expect(await screen.findByRole('heading', { name: /choose a new password/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^new password$/i), {
      target: { value: 'FreshPass99' },
    });
    fireEvent.change(screen.getByLabelText(/^confirm new password$/i), {
      target: { value: 'FreshPass99' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^reset password$/i }));

    expect(await screen.findByRole('heading', { name: /password updated/i })).toBeInTheDocument();
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeNull();

    // Late-resolving pre-reset /auth/me response must NOT restore authenticated state
    resolveSlowMe(jsonResponse({ success: true, data: sampleSession }, 200));
    await new Promise((r) => setTimeout(r, 20));
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeNull();
  });
});

