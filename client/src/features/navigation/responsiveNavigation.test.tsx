import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { AuthProvider } from '../auth/AuthContext';
import { THEME_STORAGE_KEY, ThemeProvider } from '../theme/ThemeContext';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => {
      const minWidthMatch = query.match(/\(min-width:\s*(\d+)px\)/);
      const matches = minWidthMatch ? width >= Number(minWidthMatch[1]) : false;
      return {
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  });
}

function renderAppAt(initialPath: string) {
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

describe('Responsive Design & Mobile Hamburger Navigation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
    document.body.style.overflow = '';
    setViewportWidth(375);
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  it.each([320, 375, 430, 768, 1024, 1280, 1440])(
    'renders registration page cleanly with responsive header classes at %ipx width',
    async (width) => {
      setViewportWidth(width);
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        jsonResponse(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
          },
          401
        )
      );

      renderAppAt('/register');

      expect(
        await screen.findByRole('heading', { name: /create your agency workspace/i })
      ).toBeInTheDocument();

      const hamburger = screen.getByRole('button', { name: /open navigation menu/i });
      const desktopNav = screen.getByRole('navigation', {
        name: /desktop authentication navigation/i,
      });

      expect(hamburger).toHaveClass('md:hidden');
      expect(desktopNav).toHaveClass('hidden', 'md:flex');
      expect(screen.getByRole('button', { name: /create account/i })).toHaveClass('w-full');
    }
  );

  it('opens mobile hamburger menu, locks body scroll, toggles theme inside drawer, and closes on link click, Escape, and backdrop click', async () => {
    setViewportWidth(320);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(
        {
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
        },
        401
      )
    );

    renderAppAt('/register');

    const hamburger = await screen.findByRole('button', { name: /open navigation menu/i });
    expect(hamburger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog', { name: /mobile navigation/i })).not.toBeInTheDocument();

    // 1. Open drawer
    fireEvent.click(hamburger);
    const drawer = screen.getByRole('dialog', { name: /mobile navigation/i });
    expect(drawer).toBeInTheDocument();
    expect(hamburger).toHaveAttribute('aria-expanded', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    // 2. Toggle Dark Mode inside mobile navigation drawer
    const mobileThemeToggle = within(drawer).getByRole('button', { name: /switch to dark mode/i });
    fireEvent.click(mobileThemeToggle);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(
      within(drawer).getByRole('button', { name: /switch to light mode/i })
    ).toBeInTheDocument();

    // 3. Close via Escape key and confirm body scroll lock is restored
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /mobile navigation/i })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');

    // 4. Re-open and close via backdrop click
    fireEvent.click(hamburger);
    expect(screen.getByRole('dialog', { name: /mobile navigation/i })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mobile-nav-backdrop'));
    expect(screen.queryByRole('dialog', { name: /mobile navigation/i })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');

    // 5. Re-open and click Sign In link -> navigates to /login and closes drawer
    fireEvent.click(hamburger);
    const openDrawer = screen.getByRole('dialog', { name: /mobile navigation/i });
    fireEvent.click(within(openDrawer).getByRole('link', { name: /sign in/i }));

    expect(
      await screen.findByRole('heading', { name: /sign in to your workspace/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /mobile navigation/i })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });

  it('supports desktop sidebar, mobile hamburger drawer, theme toggle, and Sign Out on /workspace', async () => {
    setViewportWidth(375);
    let authenticated = true;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        if (!authenticated) {
          return jsonResponse(
            {
              success: false,
              error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' },
            },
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

    renderAppAt('/workspace');

    expect(
      await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })
    ).toBeInTheDocument();

    // Desktop sidebar exists with hidden md:flex and mobile hamburger exists with md:hidden
    const workspaceNav = screen.getByRole('navigation', { name: /workspace navigation/i });
    expect(workspaceNav.closest('aside')).toHaveClass('hidden', 'md:flex');

    const hamburger = screen.getByRole('button', { name: /open navigation menu/i });
    expect(hamburger).toHaveClass('md:hidden');

    // Open mobile drawer on /workspace
    fireEvent.click(hamburger);
    const drawer = screen.getByRole('dialog', { name: /mobile navigation/i });
    expect(within(drawer).getByText('Lagos Pulse Studio')).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: /overview/i })).toBeInTheDocument();

    // Toggle theme inside mobile workspace drawer
    fireEvent.click(within(drawer).getByRole('button', { name: /switch to dark mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    // Click Sign Out inside mobile drawer -> logs out, closes drawer, and redirects to /login
    fireEvent.click(within(drawer).getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /sign in to your workspace/i })
      ).toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe('');

    const logoutCall = fetchMock.mock.calls.find(([u]) => u === '/api/v1/auth/logout');
    expect(logoutCall?.[1]?.method).toBe('POST');
    expect(logoutCall?.[1]?.credentials).toBe('include');
  });

  it('does not mount off-screen drawer DOM when closed, contains drawer with overflow-hidden when open, and unmounts after close', async () => {
    setViewportWidth(320);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input) === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });

    // 1. Auth drawer (/login)
    const loginRender = renderAppAt('/verify-pending');
    expect(await screen.findByRole('heading', { name: /verify your email/i })).toBeInTheDocument();
    expect(document.getElementById('auth-mobile-nav')).toBeNull();

    const authHamburger = screen.getByRole('button', { name: /open navigation menu/i });
    fireEvent.click(authHamburger);

    const authDrawerWrapper = document.getElementById('auth-mobile-nav');
    expect(authDrawerWrapper).not.toBeNull();
    expect(authDrawerWrapper).toHaveClass('fixed', 'inset-0', 'overflow-clip', 'md:hidden');
    expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.activeElement).toBe(authHamburger);
    await waitFor(() => {
      expect(document.getElementById('auth-mobile-nav')).toBeNull();
    });
    loginRender.unmount();

    // 2. Workspace drawer (/workspace)
    renderAppAt('/workspace');
    expect(
      await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })
    ).toBeInTheDocument();
    expect(document.getElementById('workspace-mobile-nav')).toBeNull();

    const workspaceHamburger = screen.getByRole('button', { name: /open navigation menu/i });
    fireEvent.click(workspaceHamburger);

    const workspaceDrawerWrapper = document.getElementById('workspace-mobile-nav');
    expect(workspaceDrawerWrapper).not.toBeNull();
    expect(workspaceDrawerWrapper).toHaveClass('fixed', 'inset-0', 'overflow-clip', 'md:hidden');
    expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);

    fireEvent.click(screen.getByRole('button', { name: /close navigation menu/i }));
    expect(document.activeElement).toBe(workspaceHamburger);
    await waitFor(() => {
      expect(document.getElementById('workspace-mobile-nav')).toBeNull();
    });
  });

  it('applies compact responsive vertical spacing, unified theme borders, and preserves all auth controls and natural workspace flow', async () => {
    setViewportWidth(1024);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input) === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });

    const registerRender = renderAppAt('/register');
    expect(
      await screen.findByRole('heading', { name: /create your agency workspace/i })
    ).toBeInTheDocument();

    const aside = document.querySelector('aside');
    const main = document.querySelector('main');
    expect(aside).toHaveClass(
      'border-b',
      'border-transparent',
      'dark:border-slate-700/70',
      'lg:border-b-0',
      'lg:border-r',
      'lg:p-7'
    );
    expect(main).toHaveClass('py-3', 'sm:py-5', 'md:py-6', 'lg:px-10', 'lg:py-7');

    // Compact <640px rules hide only redundant paragraphs below sm while keeping >=640px visible
    const asideDescription = aside?.querySelector('p');
    expect(asideDescription).toHaveClass('hidden', 'sm:block');
    const regHeading = screen.getByRole('heading', { name: /create your agency workspace/i });
    expect(regHeading).toHaveClass('text-lg', 'sm:text-2xl');
    expect(regHeading.nextElementSibling).toHaveClass('hidden', 'sm:block');

    // All Register controls, h-11 tap targets, concise hint, password toggle, and all 3 rules remain accessible
    expect(screen.getByLabelText(/full name/i)).toHaveClass('h-11');
    expect(screen.getByLabelText(/business or agency name/i)).toHaveClass('h-11');
    expect(screen.getByText(/defaults to your full name if left blank/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/work email address/i)).toHaveClass('h-11');
    expect(screen.getByLabelText(/^password$/i)).toHaveClass('h-11');
    expect(screen.getByRole('button', { name: /show password/i })).toBeInTheDocument();
    const rulesList = screen.getByRole('list', { name: /password requirements/i });
    expect(rulesList).toHaveClass('mt-1.5', 'space-y-0.5', 'sm:mt-2.5', 'sm:space-y-1');
    expect(within(rulesList).getByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(within(rulesList).getByText(/at least one letter and one number/i)).toBeInTheDocument();
    expect(within(rulesList).getByText(/72 utf-8 bytes or fewer/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toHaveClass('h-11');
    expect(screen.getByRole('link', { name: /sign in/i })).toBeInTheDocument();
    registerRender.unmount();

    // Workspace retains natural min-h-screen scrolling without h-screen or overflow-y-hidden
    const workspaceRender = renderAppAt('/workspace');
    expect(
      await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })
    ).toBeInTheDocument();
    const workspaceShell = workspaceRender.container.firstElementChild;
    expect(workspaceShell).toHaveClass('min-h-screen');
    expect(workspaceShell).not.toHaveClass('h-screen', 'overflow-y-hidden');
    workspaceRender.unmount();
  });

  it.each([320, 375, 768, 1024, 1440])(
    'renders all 6 CRM navigation items across desktop and mobile drawer at %ipx width with nested active route matching',
    async (width) => {
      setViewportWidth(width);
      document.documentElement.classList.add('dark');

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url === '/api/v1/auth/me') {
          return jsonResponse({ success: true, data: sampleSession }, 200);
        }
        if (url === '/api/v1/customers/cust_1') {
          return jsonResponse(
            {
              success: true,
              data: {
                id: 'cust_1',
                businessId: 'biz_1',
                name: 'Kolawole Adeyemi',
                phone: '+2348031112233',
                email: 'kolawole@example.ng',
                companyName: 'Adeyemi Logistics',
                notes: null,
                archivedAt: null,
                createdAt: '2026-11-19T12:00:00.000Z',
                updatedAt: '2026-11-19T12:00:00.000Z',
              },
            },
            200
          );
        }
        throw new Error(`Unexpected fetch: ${url}`);
      });

      renderAppAt('/workspace/customers/cust_1');

      expect(
        await screen.findByRole('heading', { level: 1, name: /kolawole adeyemi/i })
      ).toBeInTheDocument();

      const desktopNav = screen.getByRole('navigation', { name: /workspace navigation/i });
      const expectedLabels = [
        'Overview',
        'Customers',
        'Enquiries',
        'Tasks',
        'Follow-ups',
        'Activity History',
      ];

      for (const label of expectedLabels) {
        expect(within(desktopNav).getByRole('link', { name: label })).toBeInTheDocument();
      }

      // Nested detail route highlights Customers and NOT Overview
      expect(within(desktopNav).getByRole('link', { name: 'Customers' })).toHaveAttribute(
        'aria-current',
        'page'
      );
      expect(within(desktopNav).getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
        'aria-current',
        'page'
      );

      // Mobile drawer also lists all 6 items with matching nested active state
      const hamburger = screen.getByRole('button', { name: /open navigation menu/i });
      fireEvent.click(hamburger);
      const mobileDrawer = screen.getByRole('dialog', { name: /mobile navigation/i });
      const mobileNav = within(mobileDrawer).getByRole('navigation', {
        name: /mobile navigation links/i,
      });

      for (const label of expectedLabels) {
        expect(
          within(mobileNav).getByRole('link', { name: new RegExp(label, 'i') })
        ).toBeInTheDocument();
      }

      expect(
        within(mobileNav).getByRole('link', { name: /customers/i })
      ).toHaveAttribute('aria-current', 'page');
      expect(
        within(mobileNav).getByRole('link', { name: /overview/i })
      ).not.toHaveAttribute('aria-current', 'page');

      // Clicking Activity History inside mobile drawer navigates and closes drawer
      fireEvent.click(within(mobileNav).getByRole('link', { name: /activity history/i }));
      expect(
        await screen.findByRole('heading', { level: 1, name: /^activity history$/i })
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: /mobile navigation/i })).not.toBeInTheDocument();
      });
    }
  );
});
