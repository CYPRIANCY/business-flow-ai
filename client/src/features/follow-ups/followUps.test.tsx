import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { crmKeys } from '../../api/queryKeys';
import {
  FOLLOW_UP_STATUS_VALUES,
  type CustomerDto,
  type EnquiryDto,
  type FollowUpDto,
  type TaskDto,
} from '../../types/domain';
import { AuthProvider } from '../auth/AuthContext';
import { ThemeProvider } from '../theme/ThemeContext';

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

function makeCustomer(overrides: Partial<CustomerDto> = {}): CustomerDto {
  return {
    id: 'cust_1',
    businessId: 'biz_1',
    name: 'Kolawole Adeyemi',
    phone: '+2348031112233',
    email: 'kolawole@adeyemi.ng',
    companyName: 'Adeyemi Logistics',
    notes: null,
    archivedAt: null,
    createdAt: '2026-11-18T10:00:00.000Z',
    updatedAt: '2026-11-19T14:30:00.000Z',
    ...overrides,
  };
}

function makeEnquiry(overrides: Partial<EnquiryDto> = {}): EnquiryDto {
  return {
    id: 'enq_1',
    businessId: 'biz_1',
    customerId: 'cust_1',
    customer: {
      id: 'cust_1',
      name: 'Kolawole Adeyemi',
      companyName: 'Adeyemi Logistics',
      archivedAt: null,
    },
    prospectName: null,
    prospectPhone: null,
    prospectEmail: null,
    prospectCompany: null,
    title: 'Annual Retainer Creative Package',
    description: null,
    source: 'WhatsApp',
    status: 'QUOTATION_SENT',
    estimatedValue: '1500000.00',
    currency: 'NGN',
    receivedAt: '2026-11-20T09:30:00.000Z',
    nextFollowUpAt: '2026-11-25T14:30:00.000Z',
    lostReason: null,
    archivedAt: null,
    createdAt: '2026-11-20T09:30:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...overrides,
  };
}

function makeTask(overrides: Partial<TaskDto> = {}): TaskDto {
  return {
    id: 'task_1',
    businessId: 'biz_1',
    customerId: 'cust_1',
    enquiryId: 'enq_1',
    assigneeId: 'usr_1',
    customer: {
      id: 'cust_1',
      name: 'Kolawole Adeyemi',
      companyName: 'Adeyemi Logistics',
      archivedAt: null,
    },
    enquiry: {
      id: 'enq_1',
      title: 'Annual Retainer Creative Package',
      status: 'QUOTATION_SENT',
      customerId: 'cust_1',
      archivedAt: null,
    },
    assignee: {
      id: 'usr_1',
      name: 'Adaeze Okafor',
      email: 'adaeze@lagospulse.ng',
    },
    title: 'Prepare Retainer Proposal Deck',
    description: null,
    status: 'OPEN',
    priority: 'HIGH',
    dueAt: '2026-11-25T14:30:00.000Z',
    completedAt: null,
    archivedAt: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T12:00:00.000Z',
    ...overrides,
  };
}

function makeFollowUp(overrides: Partial<FollowUpDto> = {}): FollowUpDto {
  return {
    id: 'fu_1',
    businessId: 'biz_1',
    customerId: 'cust_1',
    enquiryId: 'enq_1',
    taskId: null,
    customer: {
      id: 'cust_1',
      name: 'Kolawole Adeyemi',
      companyName: 'Adeyemi Logistics',
      archivedAt: null,
    },
    enquiry: {
      id: 'enq_1',
      title: 'Annual Retainer Creative Package',
      status: 'QUOTATION_SENT',
      customerId: 'cust_1',
      nextFollowUpAt: '2026-11-25T14:30:00.000Z',
      archivedAt: null,
    },
    task: null,
    dueAt: '2026-11-25T14:30:00.000Z', // 15:30 Africa/Lagos
    status: 'PENDING',
    notes: 'Call procurement team to confirm retainer pricing.',
    outcome: null,
    completedAt: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T12:00:00.000Z',
    ...overrides,
  };
}

function renderFollowUpsApp(initialPath = '/workspace/follow-ups') {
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

function buildEmptyListEnvelope(pageSize = 20) {
  return {
    success: true,
    data: {
      items: [],
      meta: {
        page: 1,
        pageSize,
        total: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    },
  };
}

describe('Milestone 4, Stage 5: Follow-ups Module (mocked API)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  it('renders loading, 429 error + retry, empty state, overdue pending badge, and non-overdue completed/cancelled rows', async () => {
    let attempt = 0;
    let resolveDelayed: ((value: Response) => void) | null = null;

    const overduePending = makeFollowUp({
      id: 'fu_overdue',
      dueAt: '2020-01-10T09:00:00.000Z',
      status: 'PENDING',
      notes: 'Past-due confirmation call',
    });

    const pastCancelled = makeFollowUp({
      id: 'fu_cancelled',
      customerId: null,
      customer: null,
      enquiryId: null,
      enquiry: null,
      taskId: 'task_1',
      task: {
        id: 'task_1',
        title: 'Prepare Retainer Proposal Deck',
        status: 'OPEN',
        priority: 'HIGH',
        customerId: null,
        enquiryId: null,
        archivedAt: null,
      },
      dueAt: '2020-01-05T09:00:00.000Z',
      status: 'CANCELLED',
      notes: 'Client paused onboarding',
      outcome: 'Moved to Q2',
    });

    const pastCompleted = makeFollowUp({
      id: 'fu_completed',
      enquiryId: null,
      enquiry: null,
      dueAt: '2020-01-08T09:00:00.000Z',
      status: 'COMPLETED',
      completedAt: '2020-01-08T10:15:00.000Z',
      notes: 'Signed agreement check-in',
      outcome: 'Agreement countersigned',
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: sampleSession }, 200));
      }
      if (url.startsWith('/api/v1/customers')) {
        return Promise.resolve(jsonResponse(buildEmptyListEnvelope(100)));
      }
      if (url.startsWith('/api/v1/enquiries')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { ...buildEmptyListEnvelope(100).data, currencyTotals: [] },
          })
        );
      }
      if (url.startsWith('/api/v1/tasks')) {
        return Promise.resolve(jsonResponse(buildEmptyListEnvelope(100)));
      }
      if (url.startsWith('/api/v1/follow-ups')) {
        attempt += 1;
        if (attempt === 1) {
          return new Promise<Response>((resolve) => {
            resolveDelayed = resolve;
          });
        }
        if (attempt === 2) {
          return Promise.resolve(jsonResponse(buildEmptyListEnvelope(20)));
        }
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              items: [overduePending, pastCancelled, pastCompleted],
              meta: {
                page: 1,
                pageSize: 20,
                total: 3,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
              },
            },
          })
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderFollowUpsApp('/workspace/follow-ups');

    expect(await screen.findByText(/loading follow-ups/i)).toBeInTheDocument();

    // First resolve returns HTTP 429 rate-limit error
    resolveDelayed!(
      jsonResponse(
        {
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many requests from this IP.',
          },
        },
        429
      )
    );

    expect(await screen.findByText(/unable to load follow-ups/i)).toBeInTheDocument();
    expect(screen.getByText(/too many requests/i)).toBeInTheDocument();

    // Retry loads empty state
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText(/no follow-ups scheduled yet/i)).toBeInTheDocument();

    // Simulate reload with data
    cleanup();
    renderFollowUpsApp('/workspace/follow-ups');

    expect((await screen.findAllByText(/past-due confirmation call/i)).length).toBeGreaterThan(0);

    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    // Header + 3 rows
    expect(rows).toHaveLength(4);

    // Row 1 (PENDING & past due): shows Overdue badge + Complete + Cancel buttons
    expect(within(rows[1]).getByText('Overdue')).toBeInTheDocument();
    expect(within(rows[1]).getByRole('button', { name: /complete/i })).toBeInTheDocument();
    expect(within(rows[1]).getByRole('button', { name: /cancel/i })).toBeInTheDocument();

    // Row 2 (CANCELLED & past due): must NOT show Overdue badge and must NOT show Complete/Cancel buttons
    expect(within(rows[2]).getByText('Cancelled')).toBeInTheDocument();
    expect(within(rows[2]).queryByText('Overdue')).not.toBeInTheDocument();
    expect(within(rows[2]).queryByRole('button', { name: /complete/i })).not.toBeInTheDocument();
    expect(within(rows[2]).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();

    // Row 3 (COMPLETED & past due): must NOT show Overdue badge and must NOT show Complete/Cancel buttons
    expect(within(rows[3]).getByText('Completed')).toBeInTheDocument();
    expect(within(rows[3]).queryByText('Overdue')).not.toBeInTheDocument();
    expect(within(rows[3]).queryByRole('button', { name: /complete/i })).not.toBeInTheDocument();
    expect(within(rows[3]).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('syncs search, status, overdue, customer, enquiry, task, sort, and pagination filters with API and preserves them on Back', async () => {
    const requestedUrls: string[] = [];
    const fu1 = makeFollowUp();
    const customer = makeCustomer();
    const enquiry = makeEnquiry();
    const task = makeTask();

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: sampleSession }, 200));
      }
      if (url.startsWith('/api/v1/customers')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              items: [customer],
              meta: {
                page: 1,
                pageSize: 100,
                total: 1,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
              },
            },
          })
        );
      }
      if (url.startsWith('/api/v1/enquiries')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              items: [enquiry],
              meta: {
                page: 1,
                pageSize: 100,
                total: 1,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
              },
              currencyTotals: [],
            },
          })
        );
      }
      if (url.startsWith('/api/v1/tasks')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              items: [task],
              meta: {
                page: 1,
                pageSize: 100,
                total: 1,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
              },
            },
          })
        );
      }
      if (url.startsWith('/api/v1/follow-ups/fu_1')) {
        return Promise.resolve(jsonResponse({ success: true, data: fu1 }, 200));
      }
      if (url.startsWith('/api/v1/follow-ups')) {
        requestedUrls.push(url);
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              items: [fu1],
              meta: {
                page: url.includes('page=2') ? 2 : 1,
                pageSize: url.includes('pageSize=10') ? 10 : 20,
                total: 25,
                totalPages: 3,
                hasNextPage: !url.includes('page=3'),
                hasPreviousPage: url.includes('page=2') || url.includes('page=3'),
              },
            },
          })
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderFollowUpsApp('/workspace/follow-ups');

    expect(
      (await screen.findAllByText(/call procurement team to confirm retainer pricing/i)).length
    ).toBeGreaterThan(0);

    // Default sort is dueAt asc
    expect(requestedUrls[0]).toContain('sortBy=dueAt');
    expect(requestedUrls[0]).toContain('sortOrder=asc');

    // Change search
    fireEvent.change(
      screen.getByPlaceholderText(/search notes, outcome, customer, enquiry, or task/i),
      { target: { value: 'procurement' } }
    );
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('search=procurement'))).toBe(true);
    });

    // Change status, overdue, customer, enquiry, task, pageSize, sort
    fireEvent.change(screen.getByLabelText('Follow-up status filter'), {
      target: { value: 'PENDING' },
    });
    fireEvent.change(screen.getByLabelText('Follow-up due schedule filter'), {
      target: { value: 'overdue' },
    });
    fireEvent.change(screen.getByLabelText('Follow-up customer filter'), {
      target: { value: 'cust_1' },
    });
    fireEvent.change(screen.getByLabelText('Follow-up enquiry filter'), {
      target: { value: 'enq_1' },
    });
    fireEvent.change(screen.getByLabelText('Follow-up task filter'), {
      target: { value: 'task_1' },
    });
    fireEvent.change(screen.getByLabelText('Follow-ups per page'), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByLabelText('Sort follow-ups'), {
      target: { value: 'dueAt:desc' },
    });

    await waitFor(() => {
      const latest = requestedUrls[requestedUrls.length - 1];
      expect(latest).toContain('status=PENDING');
      expect(latest).toContain('overdue=true');
      expect(latest).toContain('customerId=cust_1');
      expect(latest).toContain('enquiryId=enq_1');
      expect(latest).toContain('taskId=task_1');
      expect(latest).toContain('pageSize=10');
      expect(latest).toContain('sortBy=dueAt');
      expect(latest).toContain('sortOrder=desc');
    });

    // Navigate to detail view and return via Back to Follow-ups
    fireEvent.click(
      screen.getByRole('link', { name: /view enquiry: annual retainer creative package/i })
    );

    expect(
      await screen.findByText(/scheduled callback timing, status, agenda notes/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /back to follow-ups/i }));

    await waitFor(() => {
      expect(screen.getByLabelText('Follow-up status filter')).toHaveValue('PENDING');
      expect(screen.getByLabelText('Follow-up due schedule filter')).toHaveValue('overdue');
      expect(screen.getByLabelText('Follow-up customer filter')).toHaveValue('cust_1');
      expect(screen.getByLabelText('Follow-up enquiry filter')).toHaveValue('enq_1');
      expect(screen.getByLabelText('Follow-up task filter')).toHaveValue('task_1');
      expect(screen.getByLabelText('Follow-ups per page')).toHaveValue('10');
      expect(screen.getByLabelText('Sort follow-ups')).toHaveValue('dueAt:desc');
    });
  });

  it('creates follow-ups linked to customer, enquiry, or task only, validates parent requirements & consistency, and excludes archived parents from create dropdowns', async () => {
    const activeCustomer = makeCustomer();
    const archivedCustomer = makeCustomer({
      id: 'cust_arch',
      name: 'Archived Client Ltd',
      archivedAt: '2026-11-01T00:00:00.000Z',
    });

    const activeEnquiry = makeEnquiry();
    const archivedEnquiry = makeEnquiry({
      id: 'enq_arch',
      title: 'Archived Campaign Enquiry',
      archivedAt: '2026-11-01T00:00:00.000Z',
    });
    const enquiryWithArchivedCustomer = makeEnquiry({
      id: 'enq_arch_cust',
      title: 'Orphaned Active Enquiry',
      customerId: 'cust_arch',
      customer: {
        id: 'cust_arch',
        name: 'Archived Client Ltd',
        companyName: null,
        archivedAt: '2026-11-01T00:00:00.000Z',
      },
    });
    const prospectEnquiry = makeEnquiry({
      id: 'enq_prospect',
      title: 'Inbound Website Prospect',
      customerId: null,
      customer: null,
      prospectName: 'Tunde Bakare',
    });

    const standaloneTask = makeTask({
      id: 'task_standalone',
      title: 'Internal Q1 Audit',
      customerId: null,
      customer: null,
      enquiryId: null,
      enquiry: null,
    });
    const archivedTask = makeTask({
      id: 'task_arch',
      title: 'Old Archived Task',
      archivedAt: '2026-11-02T00:00:00.000Z',
    });

    const createdPayloads: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url.startsWith('/api/v1/customers')) {
        const items = url.includes('includeArchived=true')
          ? [activeCustomer, archivedCustomer]
          : [activeCustomer];
        return jsonResponse({
          success: true,
          data: {
            items,
            meta: {
              page: 1,
              pageSize: 100,
              total: items.length,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          },
        });
      }
      if (url.startsWith('/api/v1/enquiries')) {
        const items = url.includes('includeArchived=true')
          ? [activeEnquiry, archivedEnquiry, enquiryWithArchivedCustomer, prospectEnquiry]
          : [activeEnquiry, enquiryWithArchivedCustomer, prospectEnquiry];
        return jsonResponse({
          success: true,
          data: {
            items,
            meta: {
              page: 1,
              pageSize: 100,
              total: items.length,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            },
            currencyTotals: [],
          },
        });
      }
      if (url.startsWith('/api/v1/tasks')) {
        const items = url.includes('includeArchived=true')
          ? [standaloneTask, archivedTask]
          : [standaloneTask];
        return jsonResponse({
          success: true,
          data: {
            items,
            meta: {
              page: 1,
              pageSize: 100,
              total: items.length,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          },
        });
      }
      if (url === '/api/v1/follow-ups' && method === 'POST') {
        const parsed = JSON.parse(String(init?.body)) as Record<string, unknown>;
        createdPayloads.push(parsed);
        const created = makeFollowUp({
          id: `fu_created_${createdPayloads.length}`,
          dueAt: String(parsed.dueAt),
          customerId: (parsed.customerId as string | undefined) ?? null,
          enquiryId: (parsed.enquiryId as string | undefined) ?? null,
          taskId: (parsed.taskId as string | undefined) ?? null,
          customer: parsed.customerId
            ? {
                id: activeCustomer.id,
                name: activeCustomer.name,
                companyName: activeCustomer.companyName,
                archivedAt: null,
              }
            : null,
          enquiry: parsed.enquiryId
            ? {
                id: activeEnquiry.id,
                title: activeEnquiry.title,
                status: activeEnquiry.status,
                customerId: activeEnquiry.customerId,
                nextFollowUpAt: String(parsed.dueAt),
                archivedAt: null,
              }
            : null,
          task: parsed.taskId
            ? {
                id: standaloneTask.id,
                title: standaloneTask.title,
                status: standaloneTask.status,
                priority: standaloneTask.priority,
                customerId: null,
                enquiryId: null,
                archivedAt: null,
              }
            : null,
          notes: (parsed.notes as string | undefined) ?? null,
        });
        return jsonResponse({ success: true, data: created }, 201);
      }
      if (url.startsWith('/api/v1/follow-ups/fu_created_')) {
        const id = url.split('/').pop()!;
        const idx = Number(id.replace('fu_created_', '')) - 1;
        const parsed = createdPayloads[idx];
        return jsonResponse({
          success: true,
          data: makeFollowUp({
            id,
            dueAt: String(parsed.dueAt),
            customerId: (parsed.customerId as string | undefined) ?? null,
            enquiryId: (parsed.enquiryId as string | undefined) ?? null,
            taskId: (parsed.taskId as string | undefined) ?? null,
            customer: parsed.customerId
              ? {
                  id: activeCustomer.id,
                  name: activeCustomer.name,
                  companyName: activeCustomer.companyName,
                  archivedAt: null,
                }
              : null,
            enquiry: parsed.enquiryId
              ? {
                  id: activeEnquiry.id,
                  title: activeEnquiry.title,
                  status: activeEnquiry.status,
                  customerId: activeEnquiry.customerId,
                  nextFollowUpAt: String(parsed.dueAt),
                  archivedAt: null,
                }
              : null,
            task: parsed.taskId
              ? {
                  id: standaloneTask.id,
                  title: standaloneTask.title,
                  status: standaloneTask.status,
                  priority: standaloneTask.priority,
                  customerId: null,
                  enquiryId: null,
                  archivedAt: null,
                }
              : null,
            notes: (parsed.notes as string | undefined) ?? null,
          }),
        });
      }
      if (url.startsWith('/api/v1/follow-ups')) {
        return jsonResponse(buildEmptyListEnvelope(20));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderFollowUpsApp('/workspace/follow-ups');

    const scheduleButtons = await screen.findAllByRole('button', { name: /schedule follow-up/i });
    fireEvent.click(scheduleButtons[0]);

    const dialog = await screen.findByRole('dialog');

    // Wait for dropdowns to populate & verify archived parents are excluded
    const customerSelect = within(dialog).getByLabelText(/linked customer/i);
    const enquirySelect = within(dialog).getByLabelText(/linked enquiry/i);
    const taskSelect = within(dialog).getByLabelText(/linked task/i);

    await waitFor(() => {
      expect(within(customerSelect).getByText(/kolawole adeyemi/i)).toBeInTheDocument();
      expect(within(enquirySelect).getByText(/annual retainer creative package/i)).toBeInTheDocument();
      expect(within(taskSelect).getByText(/internal q1 audit/i)).toBeInTheDocument();
    });

    expect(within(customerSelect).queryByText(/archived client ltd/i)).not.toBeInTheDocument();
    expect(within(enquirySelect).queryByText(/archived campaign enquiry/i)).not.toBeInTheDocument();
    expect(within(taskSelect).queryByText(/old archived task/i)).not.toBeInTheDocument();

    // Test validation: missing dueAt + missing parent link
    fireEvent.click(within(dialog).getByRole('button', { name: /schedule follow-up/i }));
    expect(
      await within(dialog).findByText(/scheduled date and time is required/i)
    ).toBeInTheDocument();

    // Fill valid Africa/Lagos dueAt (15:30 WAT -> 14:30 UTC), submit with no parent selected
    fireEvent.change(within(dialog).getByLabelText(/due date & time/i), {
      target: { value: '2026-11-26T15:30' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /schedule follow-up/i }));
    expect(
      await within(dialog).findByText(/must be linked to at least one customer, enquiry, or task/i)
    ).toBeInTheDocument();

    // Selecting active enquiry whose customer is archived shows immediate warning and blocks submit
    fireEvent.change(enquirySelect, { target: { value: 'enq_arch_cust' } });
    expect(
      await within(dialog).findByText(/enquiry belongs to an archived customer/i)
    ).toBeInTheDocument();

    // Selecting prospect enquiry clears customer; selecting active enquiry auto-syncs cust_1
    fireEvent.change(enquirySelect, { target: { value: 'enq_1' } });
    expect(customerSelect).toHaveValue('cust_1');

    // Attempting to deselect customer while keeping customer-owned enquiry triggers mismatch
    fireEvent.change(customerSelect, { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /schedule follow-up/i }));
    expect(
      await within(dialog).findByText(/customer must match the customer linked to the selected enquiry/i)
    ).toBeInTheDocument();

    // Restore matching customer and add notes, then submit enquiry-linked follow-up
    fireEvent.change(customerSelect, { target: { value: 'cust_1' } });
    fireEvent.change(within(dialog).getByLabelText(/follow-up plan \/ notes/i), {
      target: { value: 'Confirm contract signature in Lagos' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /schedule follow-up/i }));

    await waitFor(() => {
      expect(createdPayloads).toHaveLength(1);
    });

    // Verify Africa/Lagos -> UTC conversion & absence of forbidden backend-managed fields
    expect(createdPayloads[0]).toEqual({
      dueAt: '2026-11-26T14:30:00.000Z',
      status: 'PENDING',
      customerId: 'cust_1',
      enquiryId: 'enq_1',
      notes: 'Confirm contract signature in Lagos',
    });
    expect(createdPayloads[0]).not.toHaveProperty('nextFollowUpAt');
    expect(createdPayloads[0]).not.toHaveProperty('completedAt');
    expect(createdPayloads[0]).not.toHaveProperty('businessId');
    expect(createdPayloads[0]).not.toHaveProperty('actorId');
    expect(createdPayloads[0]).not.toHaveProperty('userId');

    // Lands on detail page with recalculated Enquiry next follow-up displayed
    expect(await screen.findByText(/follow-up scheduled successfully/i)).toBeInTheDocument();
    expect(screen.getByText(/enquiry next follow-up:/i)).toBeInTheDocument();

    // Also test creating a task-only follow-up
    fireEvent.click(screen.getByRole('link', { name: /back to follow-ups/i }));
    const openCreateAgain = await screen.findAllByRole('button', { name: /schedule follow-up/i });
    fireEvent.click(openCreateAgain[0]);

    const taskDialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(
        within(within(taskDialog).getByLabelText(/linked task/i)).getByText(/internal q1 audit/i)
      ).toBeInTheDocument();
    });

    fireEvent.change(within(taskDialog).getByLabelText(/due date & time/i), {
      target: { value: '2026-12-01T10:00' },
    });
    fireEvent.change(within(taskDialog).getByLabelText(/linked task/i), {
      target: { value: 'task_standalone' },
    });
    fireEvent.click(within(taskDialog).getByRole('button', { name: /schedule follow-up/i }));

    await waitFor(() => {
      expect(createdPayloads).toHaveLength(2);
    });
    expect(createdPayloads[1]).toEqual({
      dueAt: '2026-12-01T09:00:00.000Z',
      status: 'PENDING',
      taskId: 'task_standalone',
    });
  });

  it('preserves archived parents on unrelated edit/reschedule, maps backend LINK_MISMATCH errors, clears nullable fields, completes/cancels cleanly without DELETE, and invalidates Enquiry + Activity + Dashboard caches', async () => {
    const archivedCustomerFollowUp = makeFollowUp({
      id: 'fu_arch',
      customerId: 'cust_arch',
      enquiryId: 'enq_arch',
      taskId: null,
      customer: {
        id: 'cust_arch',
        name: 'Archived Client Ltd',
        companyName: null,
        archivedAt: '2026-11-01T00:00:00.000Z',
      },
      enquiry: {
        id: 'enq_arch',
        title: 'Archived Campaign Enquiry',
        status: 'ON_HOLD',
        customerId: 'cust_arch',
        nextFollowUpAt: '2026-11-25T14:30:00.000Z',
        archivedAt: '2026-11-01T00:00:00.000Z',
      },
      dueAt: '2026-11-25T14:30:00.000Z', // 15:30 Africa/Lagos
      status: 'PENDING',
      notes: 'Original agenda notes',
      outcome: 'Initial feedback',
    });

    let currentFollowUp = archivedCustomerFollowUp;
    const patchPayloads: Array<Record<string, unknown>> = [];
    const deleteCalls: string[] = [];
    let forceLinkMismatch = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (method === 'DELETE') {
        deleteCalls.push(url);
      }

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url.startsWith('/api/v1/customers')) {
        return jsonResponse({
          success: true,
          data: {
            items: [makeCustomer()],
            meta: {
              page: 1,
              pageSize: 100,
              total: 1,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          },
        });
      }
      if (url.startsWith('/api/v1/enquiries')) {
        return jsonResponse({
          success: true,
          data: {
            items: [makeEnquiry({ id: 'enq_new', title: 'New Expansion Enquiry' })],
            meta: {
              page: 1,
              pageSize: 100,
              total: 1,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            },
            currencyTotals: [],
          },
        });
      }
      if (url.startsWith('/api/v1/tasks')) {
        return jsonResponse(buildEmptyListEnvelope(100));
      }
      if (url === '/api/v1/follow-ups/fu_arch' && method === 'GET') {
        return jsonResponse({ success: true, data: currentFollowUp }, 200);
      }
      if (url === '/api/v1/follow-ups/fu_arch' && method === 'PATCH') {
        if (forceLinkMismatch) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: 'LINK_MISMATCH',
                message: 'Customer does not match enquiry relationship.',
                details: { customerId: ['Customer link rejected by server.'] },
              },
            },
            400
          );
        }

        const payload = JSON.parse(String(init?.body)) as Record<string, unknown>;
        patchPayloads.push(payload);

        currentFollowUp = {
          ...currentFollowUp,
          ...(typeof payload.dueAt === 'string' ? { dueAt: payload.dueAt } : {}),
          ...(typeof payload.status === 'string'
            ? { status: payload.status as FollowUpDto['status'] }
            : {}),
          ...('notes' in payload ? { notes: (payload.notes as string | null) ?? null } : {}),
          ...('outcome' in payload
            ? { outcome: (payload.outcome as string | null) ?? null }
            : {}),
          completedAt:
            payload.status === 'COMPLETED'
              ? '2026-11-27T11:00:00.000Z'
              : payload.status === 'CANCELLED' || payload.status === 'PENDING'
                ? null
                : currentFollowUp.completedAt,
          enquiry: currentFollowUp.enquiry
            ? {
                ...currentFollowUp.enquiry,
                nextFollowUpAt:
                  payload.status === 'COMPLETED' || payload.status === 'CANCELLED'
                    ? null
                    : typeof payload.dueAt === 'string'
                      ? payload.dueAt
                      : currentFollowUp.enquiry.nextFollowUpAt,
              }
            : null,
          updatedAt: `2026-11-26T10:0${patchPayloads.length}:00.000Z`,
        };

        return jsonResponse({ success: true, data: currentFollowUp }, 200);
      }
      return Promise.reject(new Error(`Unexpected request: ${method} ${url}`));
    });

    const { queryClient } = renderFollowUpsApp('/workspace/follow-ups/fu_arch');

    // Seed caches so we can verify invalidation across Enquiries (including old enquiry!), Activity, Dashboard
    queryClient.setQueryData(crmKeys.enquiries.lists(), { items: [], meta: {} });
    queryClient.setQueryData(crmKeys.enquiries.detail('enq_arch'), { id: 'enq_arch' });
    queryClient.setQueryData(crmKeys.customers.detail('cust_arch'), { id: 'cust_arch' });
    queryClient.setQueryData(crmKeys.activity.all, { items: [] });
    queryClient.setQueryData(crmKeys.dashboard, { summary: true });

    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    expect((await screen.findAllByText(/archived campaign enquiry/i)).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Archived')).toHaveLength(2);

    // 1. Reschedule dueAt and clear notes -> unchanged archived customerId & enquiryId must NOT be sent
    fireEvent.click(screen.getByRole('button', { name: /edit & reschedule/i }));
    const editDialog = await screen.findByRole('dialog');

    expect(within(editDialog).getByLabelText(/due date & time/i)).toHaveValue(
      '2026-11-25T15:30'
    );
    expect(
      within(editDialog).getByText(/archived client ltd — archived \(preserved link\)/i)
    ).toBeInTheDocument();
    expect(
      within(editDialog).getByText(/archived campaign enquiry — archived \(preserved link\)/i)
    ).toBeInTheDocument();

    // First verify server LINK_MISMATCH surfaces cleanly
    forceLinkMismatch = true;
    fireEvent.change(within(editDialog).getByLabelText(/due date & time/i), {
      target: { value: '2026-11-27T16:45' },
    });
    fireEvent.change(within(editDialog).getByLabelText(/follow-up plan \/ notes/i), {
      target: { value: '' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    expect(
      await within(editDialog).findByText(/customer link rejected by server/i)
    ).toBeInTheDocument();

    // Now succeed
    forceLinkMismatch = false;
    fireEvent.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(patchPayloads).toHaveLength(1);
    });
    expect(patchPayloads[0]).toEqual({
      dueAt: '2026-11-27T15:45:00.000Z',
      notes: null,
    });
    expect(patchPayloads[0]).not.toHaveProperty('customerId');
    expect(patchPayloads[0]).not.toHaveProperty('enquiryId');
    expect(patchPayloads[0]).not.toHaveProperty('nextFollowUpAt');

    // Verify invalidation touched enquiry detail, enquiry lists, customer detail, activity, and dashboard
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: crmKeys.enquiries.detail('enq_arch'),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.enquiries.lists() });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: crmKeys.customers.detail('cust_arch'),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.activity.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.dashboard });

    // 2. Complete follow-up via FollowUpActionDialog
    fireEvent.click(screen.getByRole('button', { name: /complete follow-up/i }));
    const actionDialog = await screen.findByRole('alertdialog');
    fireEvent.change(within(actionDialog).getByLabelText(/outcome summary/i), {
      target: { value: 'Client approved revised milestone plan.' },
    });
    fireEvent.click(within(actionDialog).getByRole('button', { name: /complete follow-up/i }));

    await waitFor(() => {
      expect(patchPayloads).toHaveLength(2);
    });
    expect(patchPayloads[1]).toEqual({
      status: 'COMPLETED',
      outcome: 'Client approved revised milestone plan.',
    });

    // Completed status hides Complete & Cancel buttons, shows completedAt & cleared nextFollowUpAt
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /complete follow-up/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /cancel follow-up/i })).not.toBeInTheDocument();
    });
    expect(screen.getByText(/none scheduled/i)).toBeInTheDocument();
    expect(screen.getByText(/was marked completed/i)).toBeInTheDocument();

    // Verify zero DELETE calls and valid status enum values
    expect(deleteCalls).toHaveLength(0);
    expect(FOLLOW_UP_STATUS_VALUES).toEqual(['PENDING', 'COMPLETED', 'CANCELLED']);
  });

  it('supports cancelling a pending follow-up from the list page without issuing DELETE', async () => {
    let followUp = makeFollowUp({
      id: 'fu_cancel_1',
      status: 'PENDING',
      notes: 'Check payment status',
      outcome: null,
    });
    const patchPayloads: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      expect(method).not.toBe('DELETE');

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url.startsWith('/api/v1/customers')) {
        return jsonResponse(buildEmptyListEnvelope(100));
      }
      if (url.startsWith('/api/v1/enquiries')) {
        return jsonResponse({
          success: true,
          data: { ...buildEmptyListEnvelope(100).data, currencyTotals: [] },
        });
      }
      if (url.startsWith('/api/v1/tasks')) {
        return jsonResponse(buildEmptyListEnvelope(100));
      }
      if (url === '/api/v1/follow-ups/fu_cancel_1' && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        patchPayloads.push(body);
        followUp = {
          ...followUp,
          status: 'CANCELLED',
          outcome: (body.outcome as string | undefined) ?? null,
          completedAt: null,
          updatedAt: '2026-11-26T09:00:00.000Z',
        };
        return jsonResponse({ success: true, data: followUp }, 200);
      }
      if (url.startsWith('/api/v1/follow-ups')) {
        return jsonResponse({
          success: true,
          data: {
            items: [followUp],
            meta: {
              page: 1,
              pageSize: 20,
              total: 1,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected request: ${method} ${url}`));
    });

    renderFollowUpsApp('/workspace/follow-ups');

    expect((await screen.findAllByText(/check payment status/i)).length).toBeGreaterThan(0);

    const table = screen.getByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: /cancel/i }));

    const dialog = await screen.findByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText(/cancellation reason \/ outcome/i), {
      target: { value: 'Customer deferred project until next quarter.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /cancel follow-up/i }));

    await waitFor(() => {
      expect(patchPayloads).toHaveLength(1);
    });
    expect(patchPayloads[0]).toEqual({
      status: 'CANCELLED',
      outcome: 'Customer deferred project until next quarter.',
    });
    expect(await screen.findByText(/was cancelled/i)).toBeInTheDocument();
    expect(within(table).getByText('Cancelled')).toBeInTheDocument();
  });

  it('handles invalid ID and 404 FOLLOW_UP_NOT_FOUND detail states cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: sampleSession }, 200));
      }
      if (url === '/api/v1/follow-ups/fu_missing') {
        return Promise.resolve(
          jsonResponse(
            {
              success: false,
              error: {
                code: 'FOLLOW_UP_NOT_FOUND',
                message: 'Follow-up not found in this workspace.',
              },
            },
            404
          )
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderFollowUpsApp('/workspace/follow-ups/invalid id!');
    expect(await screen.findByText(/invalid follow-up identifier/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to follow-ups/i })).toBeInTheDocument();

    cleanup();
    renderFollowUpsApp('/workspace/follow-ups/fu_missing');
    expect(await screen.findByText(/follow-up could not be found/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to follow-ups/i })).toBeInTheDocument();
  });

  it('supports mobile/desktop responsive wrappers and dark mode theme toggle cleanly', async () => {
    const fu = makeFollowUp();

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: sampleSession }, 200));
      }
      if (url.startsWith('/api/v1/customers')) {
        return Promise.resolve(jsonResponse(buildEmptyListEnvelope(100)));
      }
      if (url.startsWith('/api/v1/enquiries')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { ...buildEmptyListEnvelope(100).data, currencyTotals: [] },
          })
        );
      }
      if (url.startsWith('/api/v1/tasks')) {
        return Promise.resolve(jsonResponse(buildEmptyListEnvelope(100)));
      }
      if (url.startsWith('/api/v1/follow-ups')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              items: [fu],
              meta: {
                page: 1,
                pageSize: 20,
                total: 1,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
              },
            },
          })
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderFollowUpsApp('/workspace/follow-ups');

    const list = await screen.findByRole('list', { name: /follow-ups list/i });
    expect(list.className).toContain('md:hidden');

    const tableWrapper = screen.getByRole('table').closest('div.hidden');
    expect(tableWrapper?.className).toContain('md:block');

    const darkToggle = screen.getAllByRole('button', { name: /switch to dark mode/i })[0];
    fireEvent.click(darkToggle);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
