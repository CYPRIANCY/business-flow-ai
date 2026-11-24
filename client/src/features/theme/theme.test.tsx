import fs from 'node:fs';
import path from 'node:path';
import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { AuthProvider } from '../auth/AuthContext';
import { THEME_STORAGE_KEY, ThemeProvider } from './ThemeContext';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockMatchMedia(prefersDark: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? prefersDark : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function renderThemedAppAt(initialPath: string) {
  const queryClient = createAppQueryClient();
  return render(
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

describe('Light and Dark Mode Theme System', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
    mockMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('defaults to light mode when no saved preference exists and OS prefers light', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
        401
      )
    );

    renderThemedAppAt('/register');

    const toggle = await screen.findByRole('button', { name: /switch to dark mode/i });
    expect(toggle).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('respects OS dark preference when no saved preference exists in localStorage', async () => {
    mockMatchMedia(true);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
        401
      )
    );

    renderThemedAppAt('/login');

    const toggle = await screen.findByRole('button', { name: /switch to light mode/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('toggles theme on auth pages, persists preference across reloads, and overrides OS default', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' } },
        401
      )
    );

    const firstMount = renderThemedAppAt('/register');
    const darkToggle = await screen.findByRole('button', { name: /switch to dark mode/i });

    fireEvent.click(darkToggle);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(screen.getByRole('button', { name: /switch to light mode/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    firstMount.unmount();
    document.documentElement.classList.remove('dark');

    // Simulate reload with OS still preferring light: saved 'dark' must win
    mockMatchMedia(false);
    renderThemedAppAt('/verify-pending');

    expect(
      await screen.findByRole('button', { name: /switch to light mode/i })
    ).toBeInTheDocument();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('renders and persists the theme toggle inside the authenticated workspace shell', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input) === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });

    renderThemedAppAt('/workspace');

    expect(await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /switch to dark mode/i });
    fireEvent.click(toggle);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: /switch to light mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('applies theme synchronously via public/theme-init.js before React mounts', () => {
    const initScriptPath = path.resolve(process.cwd(), 'public/theme-init.js');
    const initScript = fs.readFileSync(initScriptPath, 'utf8');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    new Function(initScript)();

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    new Function(initScript)();

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
  });
});
