import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { listActivity } from '../../api/activity.api';
import type { ActivityEventDto, PaginationMeta } from '../../types/domain';
import { formatDateTimeInTimezone } from '../../utils/formatters';
import { AuthProvider } from '../auth/AuthContext';
import { ThemeProvider } from '../theme/ThemeContext';
import {
  resolveActivityEntityRoute,
  toWorkspaceDayEndIso,
  toWorkspaceDayStartIso,
} from './activity.schemas';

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
    defaultCurrency: 'NGN' as const,
    timezone: 'Africa/Lagos',
    role: 'OWNER' as const,
    createdAt: '2026-11-19T11:55:00.000Z',
  },
};

function makeActivityEvent(overrides: Partial<ActivityEventDto> = {}): ActivityEventDto {
  return {
    id: 'act_1',
    businessId: 'biz_1',
    actorId: 'usr_1',
    entityType: 'CUSTOMER',
    entityId: 'cust_1',
    action: 'CUSTOMER_CREATED',
    summary: 'Added customer Verve Foods Nigeria',
    metadata: null,
    createdAt: '2026-11-19T14:30:00.000Z',
    actor: {
      id: 'usr_1',
      name: 'Adaeze Okafor',
      email: 'adaeze@lagospulse.ng',
    },
    ...overrides,
  };
}

function makeMeta(overrides: Partial<PaginationMeta> = {}): PaginationMeta {
  return {
    page: 1,
    pageSize: 20,
    total: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
    ...overrides,
  };
}

function renderActivityApp(initialPath = '/workspace/activity') {
  const queryClient = createAppQueryClient();
  const rendered = render(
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
  return { ...rendered, queryClient };
}

describe('Activity History frontend module (Stage 6A)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('unwraps GET /api/v1/activity envelope once via listActivity API client', async () => {
    const sampleEvent = makeActivityEvent();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: {
          items: [sampleEvent],
          meta: makeMeta({ total: 1 }),
        },
      })
    );

    const result = await listActivity({
      page: 2,
      pageSize: 10,
      entityType: 'CUSTOMER',
      action: 'CUSTOMER_CREATED',
      search: 'Verve',
      sortOrder: 'asc',
    });

    expect(result).toEqual({
      items: [sampleEvent],
      meta: makeMeta({ total: 1 }),
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const requestedUrl = String(fetchSpy.mock.calls[0][0]);
    expect(requestedUrl).toContain('/api/v1/activity?');
    expect(requestedUrl).toContain('page=2');
    expect(requestedUrl).toContain('pageSize=10');
    expect(requestedUrl).toContain('entityType=CUSTOMER');
    expect(requestedUrl).toContain('action=CUSTOMER_CREATED');
    expect(requestedUrl).toContain('search=Verve');
    expect(requestedUrl).toContain('sortOrder=asc');
    expect(requestedUrl).not.toContain('sortBy=');
  });

  it('fetches default page=1, pageSize=20, sortOrder=desc and renders timestamps in workspace timezone and actor details', async () => {
    const events: ActivityEventDto[] = [
      makeActivityEvent({
        id: 'act_1',
        entityType: 'CUSTOMER',
        entityId: 'cust_1',
        action: 'CUSTOMER_CREATED',
        summary: 'Added customer Verve Foods Nigeria',
        createdAt: '2026-11-19T14:30:00.000Z',
        actor: {
          id: 'usr_1',
          name: 'Adaeze Okafor',
          email: 'adaeze@lagospulse.ng',
        },
      }),
      makeActivityEvent({
        id: 'act_2',
        actorId: null,
        actor: null,
        entityType: 'BUSINESS',
        entityId: 'biz_1',
        action: 'WORKSPACE_CREATED',
        summary: 'Created workspace Lagos Pulse Studio',
        createdAt: '2026-11-18T09:00:00.000Z',
      }),
    ];

    const activityUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url.startsWith('/api/v1/activity')) {
        activityUrls.push(url);
        return jsonResponse({
          success: true,
          data: {
            items: events,
            meta: makeMeta({ total: 2 }),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderActivityApp('/workspace/activity');

    expect(
      await screen.findByRole('heading', { level: 1, name: /activity history/i })
    ).toBeInTheDocument();

    expect(await screen.findByText('Added customer Verve Foods Nigeria')).toBeInTheDocument();
    expect(screen.getByText('Created workspace Lagos Pulse Studio')).toBeInTheDocument();
    expect(screen.getByText('Adaeze Okafor')).toBeInTheDocument();
    expect(screen.getByText('(adaeze@lagospulse.ng)')).toBeInTheDocument();
    expect(screen.getByText('System')).toBeInTheDocument();

    const expectedTime = formatDateTimeInTimezone('2026-11-19T14:30:00.000Z', 'Africa/Lagos');
    expect(screen.getByText(expectedTime)).toBeInTheDocument();

    expect(activityUrls).toHaveLength(1);
    const parsedUrl = new URL(activityUrls[0], 'http://localhost');
    expect(parsedUrl.searchParams.get('page')).toBe('1');
    expect(parsedUrl.searchParams.get('pageSize')).toBe('20');
    expect(parsedUrl.searchParams.get('sortOrder')).toBe('desc');
    expect(parsedUrl.searchParams.has('sortBy')).toBe(false);
  });

  it('renders all five entity types safely, links follow-ups strictly to /workspace/follow-ups/:id, and blocks malformed IDs', async () => {
    // Unit checks on resolver
    expect(resolveActivityEntityRoute('BUSINESS', 'biz_1')).toBeNull();
    expect(resolveActivityEntityRoute('CUSTOMER', '../etc/passwd')).toBeNull();
    expect(resolveActivityEntityRoute('FOLLOW_UP', 'fup_1')).toEqual({
      to: '/workspace/follow-ups/fup_1',
      label: 'View follow-up',
    });

    const events: ActivityEventDto[] = [
      makeActivityEvent({
        id: 'act_biz',
        entityType: 'BUSINESS',
        entityId: 'biz_1',
        action: 'WORKSPACE_CREATED',
        summary: 'Created workspace',
      }),
      makeActivityEvent({
        id: 'act_cust',
        entityType: 'CUSTOMER',
        entityId: 'cust_101',
        action: 'CUSTOMER_UPDATED',
        summary: 'Updated customer record',
      }),
      makeActivityEvent({
        id: 'act_enq',
        entityType: 'ENQUIRY',
        entityId: 'enq_202',
        action: 'ENQUIRY_CREATED',
        summary: 'Logged Q4 Brand Campaign enquiry',
      }),
      makeActivityEvent({
        id: 'act_task',
        entityType: 'TASK',
        entityId: 'task_303',
        action: 'TASK_ARCHIVED',
        summary: 'Archived proposal draft task',
      }),
      makeActivityEvent({
        id: 'act_fup',
        entityType: 'FOLLOW_UP',
        entityId: 'fup_404',
        action: 'FOLLOW_UP_COMPLETED',
        summary: 'Completed follow-up call',
        metadata: { enquiryId: 'enq_999', customerId: 'cust_999' },
      }),
      makeActivityEvent({
        id: 'act_bad',
        entityType: 'CUSTOMER',
        entityId: '../evil-path',
        action: 'CUSTOMER_CREATED',
        summary: 'Legacy malformed reference',
      }),
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url.startsWith('/api/v1/activity')) {
        return jsonResponse({
          success: true,
          data: {
            items: events,
            meta: makeMeta({ total: events.length }),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderActivityApp('/workspace/activity');

    expect(await screen.findByText('Created workspace')).toBeInTheDocument();

    expect(screen.getByText('Workspace event')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view customer/i })).toHaveAttribute(
      'href',
      '/workspace/customers/cust_101'
    );
    expect(screen.getByRole('link', { name: /view enquiry/i })).toHaveAttribute(
      'href',
      '/workspace/enquiries/enq_202'
    );
    expect(screen.getByRole('link', { name: /view task/i })).toHaveAttribute(
      'href',
      '/workspace/tasks/task_303'
    );

    // Follow-up MUST point to /workspace/follow-ups/fup_404, never to metadata.enquiryId (enq_999)
    const followUpLink = screen.getByRole('link', { name: /view follow-up/i });
    expect(followUpLink).toHaveAttribute('href', '/workspace/follow-ups/fup_404');
    expect(followUpLink.getAttribute('href')).not.toContain('enq_999');

    // Malformed ID must not generate a link
    expect(screen.getByText('Unavailable link')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /view customer/i })).toHaveLength(1);
  });

  it('synchronizes search, entityType, action, sortOrder, and pagination with URL and API queries', async () => {
    const activityUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url.startsWith('/api/v1/activity')) {
        activityUrls.push(url);
        const parsed = new URL(url, 'http://localhost');
        const page = Number(parsed.searchParams.get('page') ?? '1');
        return jsonResponse({
          success: true,
          data: {
            items: [
              makeActivityEvent({
                id: `act_page_${page}`,
                summary: `Event on page ${page}`,
              }),
            ],
            meta: makeMeta({
              page,
              pageSize: Number(parsed.searchParams.get('pageSize') ?? '20'),
              total: 30,
              totalPages: 2,
              hasNextPage: page < 2,
              hasPreviousPage: page > 1,
            }),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderActivityApp(
      '/workspace/activity?entityType=ENQUIRY&action=ENQUIRY_CREATED&search=retainer&sortOrder=asc&page=2&pageSize=10'
    );

    expect(await screen.findByText('Event on page 2')).toBeInTheDocument();
    expect(screen.getByLabelText(/filter by entity type/i)).toHaveValue('ENQUIRY');
    expect(screen.getByLabelText(/filter by action/i)).toHaveValue('ENQUIRY_CREATED');
    expect(screen.getByLabelText(/search activity summaries/i)).toHaveValue('retainer');
    expect(screen.getByLabelText(/sort order/i)).toHaveValue('asc');
    expect(screen.getByLabelText(/events per page/i)).toHaveValue('10');

    const initialParsed = new URL(activityUrls[0], 'http://localhost');
    expect(initialParsed.searchParams.get('entityType')).toBe('ENQUIRY');
    expect(initialParsed.searchParams.get('action')).toBe('ENQUIRY_CREATED');
    expect(initialParsed.searchParams.get('search')).toBe('retainer');
    expect(initialParsed.searchParams.get('sortOrder')).toBe('asc');
    expect(initialParsed.searchParams.get('page')).toBe('2');
    expect(initialParsed.searchParams.get('pageSize')).toBe('10');

    // Change entity filter and verify page resets to 1 and new query runs
    fireEvent.change(screen.getByLabelText(/filter by entity type/i), {
      target: { value: 'TASK' },
    });

    await waitFor(() => {
      const lastUrl = new URL(activityUrls[activityUrls.length - 1], 'http://localhost');
      expect(lastUrl.searchParams.get('entityType')).toBe('TASK');
      expect(lastUrl.searchParams.get('page')).toBe('1');
    });

    // Update search (debounced)
    fireEvent.change(screen.getByLabelText(/search activity summaries/i), {
      target: { value: 'proposal' },
    });

    await waitFor(() => {
      const lastUrl = new URL(activityUrls[activityUrls.length - 1], 'http://localhost');
      expect(lastUrl.searchParams.get('search')).toBe('proposal');
    });

    // Navigate to Next page
    fireEvent.click(screen.getByRole('button', { name: /^next$/i }));

    await waitFor(() => {
      const lastUrl = new URL(activityUrls[activityUrls.length - 1], 'http://localhost');
      expect(lastUrl.searchParams.get('page')).toBe('2');
    });
  });

  it('converts calendar dates using workspace timezone (Africa/Lagos) and blocks invalid ranges without issuing API calls', async () => {
    expect(toWorkspaceDayStartIso('2026-11-19', 'Africa/Lagos')).toBe('2026-11-18T23:00:00.000Z');
    expect(toWorkspaceDayEndIso('2026-11-19', 'Africa/Lagos')).toBe('2026-11-19T22:59:59.999Z');

    const activityUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url.startsWith('/api/v1/activity')) {
        activityUrls.push(url);
        return jsonResponse({
          success: true,
          data: {
            items: [makeActivityEvent()],
            meta: makeMeta({ total: 1 }),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderActivityApp('/workspace/activity');

    expect(await screen.findByText('Added customer Verve Foods Nigeria')).toBeInTheDocument();
    const initialCount = activityUrls.length;

    fireEvent.change(screen.getByLabelText(/from date/i), {
      target: { value: '2026-11-18' },
    });
    fireEvent.change(screen.getByLabelText(/to date/i), {
      target: { value: '2026-11-19' },
    });

    await waitFor(() => {
      expect(activityUrls.length).toBeGreaterThan(initialCount);
      const lastUrl = new URL(activityUrls[activityUrls.length - 1], 'http://localhost');
      expect(lastUrl.searchParams.get('from')).toBe('2026-11-17T23:00:00.000Z');
      expect(lastUrl.searchParams.get('to')).toBe('2026-11-19T22:59:59.999Z');
    });

    const countBeforeInvalidRange = activityUrls.length;

    // Set start date AFTER end date -> must show validation error and NOT issue API request
    fireEvent.change(screen.getByLabelText(/from date/i), {
      target: { value: '2026-11-22' },
    });

    expect(await screen.findByText(/invalid date range/i)).toBeInTheDocument();
    expect(
      screen.getByText(/start date must be on or before end date/i)
    ).toBeInTheDocument();
    expect(activityUrls).toHaveLength(countBeforeInvalidRange);
  });

  it('displays contextual entity/actor filter chips and clears filters cleanly', async () => {
    const activityUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url.startsWith('/api/v1/activity')) {
        activityUrls.push(url);
        return jsonResponse({
          success: true,
          data: {
            items: [makeActivityEvent()],
            meta: makeMeta({ total: 1 }),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderActivityApp('/workspace/activity?entityType=CUSTOMER&entityId=cust_1&actorId=usr_1');

    expect(await screen.findByText('Customer ID: cust_1')).toBeInTheDocument();
    expect(screen.getByText('Actor ID: usr_1')).toBeInTheDocument();

    const firstUrl = new URL(activityUrls[0], 'http://localhost');
    expect(firstUrl.searchParams.get('entityType')).toBe('CUSTOMER');
    expect(firstUrl.searchParams.get('entityId')).toBe('cust_1');
    expect(firstUrl.searchParams.get('actorId')).toBe('usr_1');

    // Remove actor chip individually
    fireEvent.click(screen.getByRole('button', { name: /remove actor filter/i }));

    await waitFor(() => {
      expect(screen.queryByText('Actor ID: usr_1')).not.toBeInTheDocument();
      const lastUrl = new URL(activityUrls[activityUrls.length - 1], 'http://localhost');
      expect(lastUrl.searchParams.has('actorId')).toBe(false);
      expect(lastUrl.searchParams.get('entityId')).toBe('cust_1');
    });

    // Clear all filters
    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));

    await waitFor(() => {
      expect(screen.queryByText('Customer ID: cust_1')).not.toBeInTheDocument();
      const lastUrl = new URL(activityUrls[activityUrls.length - 1], 'http://localhost');
      expect(lastUrl.searchParams.has('entityId')).toBe(false);
      expect(lastUrl.searchParams.has('entityType')).toBe(false);
    });
  });

  it('renders distinct initial and filtered empty states', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url.startsWith('/api/v1/activity')) {
        return jsonResponse({
          success: true,
          data: {
            items: [],
            meta: makeMeta({ total: 0, totalPages: 0 }),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderActivityApp('/workspace/activity');

    expect(await screen.findByText(/no activity recorded yet/i)).toBeInTheDocument();

    // Apply an action filter -> should switch to filtered empty state with Clear filters action
    fireEvent.change(screen.getByLabelText(/filter by action/i), {
      target: { value: 'TASK_ARCHIVED' },
    });

    expect(await screen.findByText(/no matching activity events/i)).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: /clear filters/i }).length
    ).toBeGreaterThanOrEqual(1);
  });

  it('handles server errors with retry and triggers session expiration redirect on 401', async () => {
    let failCount = 0;
    let trigger401 = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession });
      }
      if (url.startsWith('/api/v1/activity')) {
        if (trigger401) {
          return jsonResponse(
            { success: false, error: { code: 'UNAUTHORIZED', message: 'Session expired.' } },
            401
          );
        }
        failCount += 1;
        if (failCount <= 2) {
          return jsonResponse(
            {
              success: false,
              error: { code: 'INTERNAL_SERVER_ERROR', message: 'Temporary database outage.' },
            },
            500
          );
        }
        return jsonResponse({
          success: true,
          data: {
            items: [makeActivityEvent({ summary: 'Recovered event after retry' })],
            meta: makeMeta({ total: 1 }),
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderActivityApp('/workspace/activity');

    expect(
      await screen.findByText(/unable to load activity history/i, {}, { timeout: 4000 })
    ).toBeInTheDocument();
    expect(screen.getByText(/temporary database outage/i)).toBeInTheDocument();

    // Retry loads successfully
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('Recovered event after retry')).toBeInTheDocument();

    // Trigger 401 on subsequent activity query -> redirects to /login
    trigger401 = true;
    fireEvent.change(screen.getByLabelText(/sort order/i), {
      target: { value: 'asc' },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /sign in to your workspace/i })
      ).toBeInTheDocument();
    });
  });
});
