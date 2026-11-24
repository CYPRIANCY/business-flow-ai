import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { crmKeys } from '../../api/queryKeys';
import type { ActivityEventDto, CurrencySummary, PaginationMeta } from '../../types/domain';
import { formatDateTimeInTimezone, formatMoney } from '../../utils/formatters';
import { AuthProvider } from '../auth/AuthContext';
import { ThemeProvider } from '../theme/ThemeContext';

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
    defaultCurrency: 'NGN' as const,
    timezone: 'Africa/Lagos',
    role: 'OWNER' as const,
    createdAt: '2026-11-19T11:55:00.000Z',
  },
};

function makeMeta(total: number, pageSize = 1): PaginationMeta {
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  return {
    page: 1,
    pageSize,
    total,
    totalPages,
    hasNextPage: totalPages > 1,
    hasPreviousPage: false,
  };
}

function makeActivity(index: number, overrides: Partial<ActivityEventDto> = {}): ActivityEventDto {
  return {
    id: `act_${index}`,
    businessId: 'biz_1',
    actorId: 'usr_1',
    entityType: 'CUSTOMER',
    entityId: `cust_${index}`,
    action: 'CUSTOMER_CREATED',
    summary: `Activity summary #${index}`,
    metadata: null,
    createdAt: `2026-11-20T1${Math.min(index, 9)}:00:00.000Z`,
    actor: {
      id: 'usr_1',
      name: 'Adaeze Okafor',
      email: 'adaeze@lagospulse.ng',
    },
    ...overrides,
  };
}

function renderDashboardApp(initialPath = '/workspace') {
  const queryClient = createAppQueryClient();
  const view = render(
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
  return { ...view, queryClient };
}

describe('Workspace Dashboard integration (Stage 6B, mocked API)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    setViewportWidth(1280);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('fetches exact endpoints, renders all 7 approved dashboard sections, separate currency totals, and safe deep links', async () => {
    const requestedUrls: string[] = [];
    const currencyTotals: CurrencySummary[] = [
      { currency: 'USD', totalAmount: '12500.50', count: 2 },
      { currency: 'NGN', totalAmount: '4750000.00', count: 5 },
    ];

    const recentEvents: ActivityEventDto[] = [
      makeActivity(1, {
        entityType: 'FOLLOW_UP',
        entityId: 'fup_88',
        action: 'FOLLOW_UP_CREATED',
        summary: 'Scheduled follow-up call for Adeyemi retainer',
        metadata: { enquiryId: 'enq_999' },
      }),
      makeActivity(2, { entityType: 'ENQUIRY', entityId: 'enq_12', action: 'ENQUIRY_CREATED' }),
      makeActivity(3, { entityType: 'TASK', entityId: 'task_33', action: 'TASK_UPDATED' }),
      makeActivity(4),
      makeActivity(5),
      makeActivity(6),
      makeActivity(7),
      makeActivity(8, {
        actorId: null,
        actor: null,
        entityType: 'BUSINESS',
        entityId: 'biz_1',
        action: 'WORKSPACE_CREATED',
      }),
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url === '/api/v1/customers?page=1&pageSize=1') {
        return jsonResponse({
          success: true,
          data: {
            items: [{ id: 'cust_1' }],
            meta: makeMeta(42, 1),
          },
        });
      }
      if (url === '/api/v1/enquiries?page=1&pageSize=1') {
        return jsonResponse({
          success: true,
          data: {
            items: [{ id: 'enq_1', estimatedValue: '1000.00', currency: 'NGN' }],
            meta: makeMeta(19, 1),
            currencyTotals,
          },
        });
      }
      if (url === '/api/v1/tasks?page=1&pageSize=1&status=OPEN') {
        return jsonResponse({
          success: true,
          data: {
            items: [{ id: 'task_open_1' }],
            meta: makeMeta(11, 1),
          },
        });
      }
      if (url === '/api/v1/tasks?page=1&pageSize=1&status=IN_PROGRESS') {
        return jsonResponse({
          success: true,
          data: {
            items: [{ id: 'task_prog_1' }],
            meta: makeMeta(6, 1),
          },
        });
      }
      if (url === '/api/v1/tasks?page=1&pageSize=1&status=COMPLETED') {
        return jsonResponse({
          success: true,
          data: {
            items: [{ id: 'task_comp_1' }],
            meta: makeMeta(28, 1),
          },
        });
      }
      if (url === '/api/v1/tasks?page=1&pageSize=1&overdue=true') {
        return jsonResponse({
          success: true,
          data: {
            items: [{ id: 'task_1' }],
            meta: makeMeta(4, 1),
          },
        });
      }
      if (url === '/api/v1/follow-ups?page=1&pageSize=1&status=PENDING') {
        return jsonResponse({
          success: true,
          data: {
            items: [{ id: 'fup_1' }],
            meta: makeMeta(9, 1),
          },
        });
      }
      if (url === '/api/v1/follow-ups?page=1&pageSize=1&overdue=true') {
        return jsonResponse({
          success: true,
          data: {
            items: [{ id: 'fup_2' }],
            meta: makeMeta(2, 1),
          },
        });
      }
      if (url === '/api/v1/activity?page=1&pageSize=8&sortOrder=desc') {
        return jsonResponse({
          success: true,
          data: {
            items: recentEvents,
            meta: makeMeta(25, 8),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderDashboardApp('/workspace');

    expect(
      await screen.findByRole('heading', { name: /welcome, adaeze okafor/i })
    ).toBeInTheDocument();

    // Top KPI counts from server metadata (Overdue Tasks moved out to Task Overview without duplication)
    const keyMetricsSection = screen.getByRole('region', { name: /workspace key metrics/i });
    expect(await screen.findByTestId('metric-value-active-customers')).toHaveTextContent('42');
    expect(screen.getByTestId('metric-value-active-enquiries')).toHaveTextContent('19');
    expect(screen.getByTestId('metric-value-pending-follow-ups')).toHaveTextContent('9');
    expect(screen.getByTestId('metric-value-overdue-follow-ups')).toHaveTextContent('2');
    expect(
      within(keyMetricsSection).queryByTestId('metric-value-overdue-tasks')
    ).not.toBeInTheDocument();

    // Dedicated Task Overview section with 4 task metrics from meta.total
    const taskOverviewSection = screen.getByRole('region', { name: /task overview/i });
    expect(
      within(taskOverviewSection).getByRole('heading', { name: /^task overview$/i })
    ).toBeInTheDocument();
    expect(await within(taskOverviewSection).findByTestId('metric-value-open-tasks')).toHaveTextContent(
      '11'
    );
    expect(
      within(taskOverviewSection).getByTestId('metric-value-in-progress')
    ).toHaveTextContent('6');
    expect(
      within(taskOverviewSection).getByTestId('metric-value-completed-tasks')
    ).toHaveTextContent('28');
    expect(
      within(taskOverviewSection).getByTestId('metric-value-overdue-tasks')
    ).toHaveTextContent('4');
    expect(screen.getAllByTestId('metric-value-overdue-tasks')).toHaveLength(1);

    // Deep links to filtered CRM pages
    expect(screen.getByRole('link', { name: /view customers/i })).toHaveAttribute(
      'href',
      '/workspace/customers'
    );
    expect(screen.getByRole('link', { name: /view enquiries/i })).toHaveAttribute(
      'href',
      '/workspace/enquiries'
    );
    expect(screen.getByRole('link', { name: /view pending/i })).toHaveAttribute(
      'href',
      '/workspace/follow-ups?status=PENDING'
    );
    expect(screen.getByRole('link', { name: /^view overdue$/i })).toHaveAttribute(
      'href',
      '/workspace/follow-ups?overdue=overdue'
    );
    expect(
      within(taskOverviewSection).getByRole('link', { name: /view open tasks/i })
    ).toHaveAttribute('href', '/workspace/tasks?status=OPEN');
    expect(
      within(taskOverviewSection).getByRole('link', { name: /view in-progress tasks/i })
    ).toHaveAttribute('href', '/workspace/tasks?status=IN_PROGRESS');
    expect(
      within(taskOverviewSection).getByRole('link', { name: /view completed tasks/i })
    ).toHaveAttribute('href', '/workspace/tasks?status=COMPLETED');
    expect(
      within(taskOverviewSection).getByRole('link', { name: /view overdue tasks/i })
    ).toHaveAttribute('href', '/workspace/tasks?overdue=overdue');

    // Currency totals rendered separately via formatMoney (workspace default NGN first, never summed)
    const currencySection = screen.getByRole('region', {
      name: /estimated enquiry value by currency/i,
    });
    expect(
      within(currencySection).getByText(formatMoney('4750000.00', 'NGN'))
    ).toBeInTheDocument();
    expect(
      within(currencySection).getByText(formatMoney('12500.50', 'USD'))
    ).toBeInTheDocument();
    expect(within(currencySection).getByText('5 priced enquiries')).toBeInTheDocument();
    expect(within(currencySection).getByText('2 priced enquiries')).toBeInTheDocument();

    // 8 recent activity events newest first + Follow-up links to /workspace/follow-ups/fup_88 (not enq_999)
    const activityList = screen.getByRole('list', { name: /recent workspace activity/i });
    expect(within(activityList).getAllByRole('listitem')).toHaveLength(8);
    expect(
      within(activityList).getByText('Scheduled follow-up call for Adeyemi retainer')
    ).toBeInTheDocument();

    const followUpLink = within(activityList).getByRole('link', { name: /view follow-up/i });
    expect(followUpLink).toHaveAttribute('href', '/workspace/follow-ups/fup_88');
    expect(followUpLink.getAttribute('href')).not.toContain('enq_999');

    expect(
      within(activityList).getByText(
        formatDateTimeInTimezone('2026-11-20T11:00:00.000Z', 'Africa/Lagos')
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view all activity/i })).toHaveAttribute(
      'href',
      '/workspace/activity'
    );

    // Ensure no client identity or unsupported endpoints/params were sent
    for (const url of requestedUrls) {
      expect(url).not.toContain('/api/v1/dashboard');
      expect(url).not.toContain('businessId=');
      expect(url).not.toContain('actorId=');
      expect(url).not.toContain('archived=true');
      expect(url).not.toContain('includeArchived=true');
      expect(url).not.toContain('status=CANCELLED');
    }
    expect(requestedUrls).toContain('/api/v1/customers?page=1&pageSize=1');
    expect(requestedUrls).toContain('/api/v1/enquiries?page=1&pageSize=1');
    expect(requestedUrls).toContain('/api/v1/tasks?page=1&pageSize=1&status=OPEN');
    expect(requestedUrls).toContain('/api/v1/tasks?page=1&pageSize=1&status=IN_PROGRESS');
    expect(requestedUrls).toContain('/api/v1/tasks?page=1&pageSize=1&status=COMPLETED');
    expect(requestedUrls).toContain('/api/v1/tasks?page=1&pageSize=1&overdue=true');
    expect(requestedUrls).toContain('/api/v1/follow-ups?page=1&pageSize=1&status=PENDING');
    expect(requestedUrls).toContain('/api/v1/follow-ups?page=1&pageSize=1&overdue=true');
    expect(requestedUrls).toContain('/api/v1/activity?page=1&pageSize=8&sortOrder=desc');
  });

  it('handles independent loading, partial endpoint failure without showing zero, and per-section retry recovery', async () => {
    let openTasksFailed = true;
    let overdueTasksFailed = true;
    let activityFailed = true;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url === '/api/v1/customers?page=1&pageSize=1') {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(14, 1) } });
      }
      if (url === '/api/v1/enquiries?page=1&pageSize=1') {
        return jsonResponse({
          success: true,
          data: {
            items: [],
            meta: makeMeta(7, 1),
            currencyTotals: [{ currency: 'NGN', totalAmount: '500000.00', count: 3 }],
          },
        });
      }
      if (url === '/api/v1/tasks?page=1&pageSize=1&status=OPEN') {
        if (openTasksFailed) {
          return jsonResponse(
            {
              success: false,
              error: { code: 'INTERNAL_SERVER_ERROR', message: 'Open task query failed.' },
            },
            500
          );
        }
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(8, 1) } });
      }
      if (url === '/api/v1/tasks?page=1&pageSize=1&status=IN_PROGRESS') {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(5, 1) } });
      }
      if (url === '/api/v1/tasks?page=1&pageSize=1&status=COMPLETED') {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(12, 1) } });
      }
      if (url === '/api/v1/tasks?page=1&pageSize=1&overdue=true') {
        if (overdueTasksFailed) {
          return jsonResponse(
            {
              success: false,
              error: { code: 'INTERNAL_SERVER_ERROR', message: 'Task service unavailable.' },
            },
            500
          );
        }
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(3, 1) } });
      }
      if (url === '/api/v1/follow-ups?page=1&pageSize=1&status=PENDING') {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(6, 1) } });
      }
      if (url === '/api/v1/follow-ups?page=1&pageSize=1&overdue=true') {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(1, 1) } });
      }
      if (url === '/api/v1/activity?page=1&pageSize=8&sortOrder=desc') {
        if (activityFailed) {
          return jsonResponse(
            {
              success: false,
              error: { code: 'INTERNAL_SERVER_ERROR', message: 'Activity feed unavailable.' },
            },
            500
          );
        }
        return jsonResponse({
          success: true,
          data: {
            items: [makeActivity(1, { summary: 'Recovered recent activity item' })],
            meta: makeMeta(1, 8),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderDashboardApp('/workspace');

    // Healthy sections load without waiting for failed ones
    expect(await screen.findByTestId('metric-value-active-customers')).toHaveTextContent('14');
    expect(screen.getByTestId('metric-value-active-enquiries')).toHaveTextContent('7');
    expect(screen.getByTestId('metric-value-pending-follow-ups')).toHaveTextContent('6');
    expect(screen.getByTestId('metric-value-overdue-follow-ups')).toHaveTextContent('1');
    expect(await screen.findByTestId('metric-value-in-progress')).toHaveTextContent('5');
    expect(await screen.findByTestId('metric-value-completed-tasks')).toHaveTextContent('12');

    // Failed sections show error + retry and NEVER substitute 0
    expect(
      await screen.findByText(/open task query failed/i, {}, { timeout: 4000 })
    ).toBeInTheDocument();
    expect(screen.queryByTestId('metric-value-open-tasks')).not.toBeInTheDocument();

    expect(
      await screen.findByText(/task service unavailable/i, {}, { timeout: 4000 })
    ).toBeInTheDocument();
    expect(screen.queryByTestId('metric-value-overdue-tasks')).not.toBeInTheDocument();

    expect(
      await screen.findByText(/unable to load recent activity/i, {}, { timeout: 4000 })
    ).toBeInTheDocument();
    expect(screen.getByText(/activity feed unavailable/i)).toBeInTheDocument();

    // Retry open tasks independently
    openTasksFailed = false;
    fireEvent.click(screen.getByRole('button', { name: /retry loading open tasks/i }));
    expect(await screen.findByTestId('metric-value-open-tasks')).toHaveTextContent('8');

    // Retry overdue tasks independently
    overdueTasksFailed = false;
    fireEvent.click(screen.getByRole('button', { name: /retry loading overdue tasks/i }));
    expect(await screen.findByTestId('metric-value-overdue-tasks')).toHaveTextContent('3');

    // Retry recent activity independently
    activityFailed = false;
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('Recovered recent activity item')).toBeInTheDocument();
  });

  it('renders honest empty states when no currency totals or recent activity exist', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url === '/api/v1/enquiries?page=1&pageSize=1') {
        return jsonResponse({
          success: true,
          data: { items: [], meta: makeMeta(2, 1), currencyTotals: [] },
        });
      }
      if (url.startsWith('/api/v1/activity')) {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(0, 8) } });
      }
      if (
        url.startsWith('/api/v1/customers') ||
        url.startsWith('/api/v1/tasks') ||
        url.startsWith('/api/v1/follow-ups')
      ) {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(0, 1) } });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderDashboardApp('/workspace');

    expect(
      await screen.findByText(/no active enquiries have an estimated value yet/i)
    ).toBeInTheDocument();
    expect(await screen.findByText(/no recent activity yet/i)).toBeInTheDocument();
  });

  it('renders cleanly at 320px narrow mobile and dark mode without horizontal overflow classes', async () => {
    setViewportWidth(320);
    document.documentElement.classList.add('dark');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url === '/api/v1/enquiries?page=1&pageSize=1') {
        return jsonResponse({
          success: true,
          data: {
            items: [],
            meta: makeMeta(1, 1),
            currencyTotals: [{ currency: 'NGN', totalAmount: '250000.00', count: 1 }],
          },
        });
      }
      if (
        url.startsWith('/api/v1/customers') ||
        url.startsWith('/api/v1/tasks') ||
        url.startsWith('/api/v1/follow-ups') ||
        url.startsWith('/api/v1/activity')
      ) {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(0, 1) } });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderDashboardApp('/workspace');

    expect(await screen.findByTestId('metric-value-active-enquiries')).toHaveTextContent('1');
    expect(screen.getByRole('heading', { name: /^task overview$/i })).toBeInTheDocument();
    expect(await screen.findByTestId('metric-value-open-tasks')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-value-in-progress')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-value-completed-tasks')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-value-overdue-tasks')).toHaveTextContent('0');
    expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
  });

  it('clears CRM cache and redirects to /login when a dashboard endpoint returns 401', async () => {
    let return401 = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (return401) {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Session expired.' } },
          401
        );
      }
      if (url === '/api/v1/enquiries?page=1&pageSize=1') {
        return jsonResponse({
          success: true,
          data: { items: [], meta: makeMeta(3, 1), currencyTotals: [] },
        });
      }
      if (
        url.startsWith('/api/v1/customers') ||
        url.startsWith('/api/v1/tasks') ||
        url.startsWith('/api/v1/follow-ups') ||
        url.startsWith('/api/v1/activity')
      ) {
        return jsonResponse({ success: true, data: { items: [], meta: makeMeta(0, 1) } });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const { queryClient } = renderDashboardApp('/workspace');

    expect(await screen.findByTestId('metric-value-active-enquiries')).toHaveTextContent('3');

    return401 = true;
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /sign in to your workspace/i })
      ).toBeInTheDocument();
    });

    expect(queryClient.getQueryCache().findAll({ queryKey: crmKeys.all })).toHaveLength(0);
  });
});
