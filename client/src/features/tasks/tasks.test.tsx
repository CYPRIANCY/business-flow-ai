import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { crmKeys } from '../../api/queryKeys';
import {
  TASK_PRIORITY_VALUES,
  TASK_STATUS_VALUES,
  type CustomerDto,
  type EnquiryDto,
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
    status: 'NEW',
    estimatedValue: '1500000.00',
    currency: 'NGN',
    receivedAt: '2026-11-20T09:30:00.000Z',
    nextFollowUpAt: null,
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
      status: 'NEW',
      customerId: 'cust_1',
      archivedAt: null,
    },
    assignee: {
      id: 'usr_1',
      name: 'Adaeze Okafor',
      email: 'adaeze@lagospulse.ng',
    },
    title: 'Prepare Retainer Proposal Deck',
    description: 'Include deliverables schedule and Q1 milestones.',
    status: 'OPEN',
    priority: 'HIGH',
    dueAt: '2026-11-25T14:30:00.000Z', // 15:30 Africa/Lagos
    completedAt: null,
    archivedAt: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T12:00:00.000Z',
    ...overrides,
  };
}

function renderTasksApp(initialPath = '/workspace/tasks') {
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

describe('Milestone 4, Stage 4: Tasks Module (mocked API)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  it('renders loading, 429 error + retry, empty state, and populated task list with overdue indicator', async () => {
    let attempt = 0;
    let resolveDelayed: ((value: Response) => void) | null = null;

    const overdueTask = makeTask({
      id: 'task_overdue',
      title: 'Send Past-Due Contract Draft',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      dueAt: '2020-01-10T09:00:00.000Z',
      assigneeId: null,
      assignee: null,
    });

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
              items: [],
              meta: {
                page: 1,
                pageSize: 100,
                total: 0,
                totalPages: 0,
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
              items: [],
              meta: {
                page: 1,
                pageSize: 100,
                total: 0,
                totalPages: 0,
                hasNextPage: false,
                hasPreviousPage: false,
              },
              currencyTotals: [],
            },
          })
        );
      }
      if (url.startsWith('/api/v1/tasks')) {
        attempt += 1;
        if (attempt === 1) {
          return new Promise<Response>((resolve) => {
            resolveDelayed = resolve;
          });
        }
        if (attempt === 2) {
          return Promise.resolve(
            jsonResponse({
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
            })
          );
        }
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              items: [overdueTask],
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
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const firstRender = renderTasksApp('/workspace/tasks');

    expect(await screen.findByText(/loading tasks/i)).toBeInTheDocument();

    resolveDelayed!(
      jsonResponse(
        {
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests were sent in a short time. Please wait a moment and try again.',
          },
        },
        429
      )
    );

    expect(await screen.findByText(/unable to load tasks/i)).toBeInTheDocument();
    expect(screen.getByText(/too many requests/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText(/no tasks yet/i)).toBeInTheDocument();

    firstRender.unmount();

    renderTasksApp('/workspace/tasks');
    expect((await screen.findAllByText('Send Past-Due Contract Draft')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Overdue').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unassigned').length).toBeGreaterThan(0);
  });

  it('supports search, status/priority/customer/enquiry/assignee/overdue/archive filters, sorting, pagination, and URL preservation across detail navigation', async () => {
    const activeCustomer = makeCustomer({ id: 'cust_1', name: 'Kolawole Adeyemi' });
    const activeEnquiry = makeEnquiry({ id: 'enq_1', title: 'Retainer Proposal' });
    const activeTask = makeTask({ id: 'task_1', title: 'Draft Media Plan', status: 'OPEN', priority: 'HIGH' });
    const archivedTask = makeTask({
      id: 'task_2',
      title: 'Archived Kickoff Checklist',
      status: 'COMPLETED',
      priority: 'URGENT',
      completedAt: '2026-11-19T16:00:00.000Z',
      archivedAt: '2026-11-20T18:00:00.000Z',
    });

    const requestedTaskUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url.startsWith('/api/v1/customers')) {
        return jsonResponse({
          success: true,
          data: {
            items: [activeCustomer],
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
            items: [activeEnquiry],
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
      if (url === '/api/v1/tasks/task_2') {
        return jsonResponse({ success: true, data: archivedTask }, 200);
      }
      if (url.startsWith('/api/v1/tasks')) {
        requestedTaskUrls.push(url);
        const parsedUrl = new URL(url, 'http://localhost');
        const page = Number(parsedUrl.searchParams.get('page') ?? '1');
        const includeArchived = parsedUrl.searchParams.get('includeArchived') === 'true';
        const archived = parsedUrl.searchParams.get('archived') === 'true';

        expect(
          parsedUrl.searchParams.has('archived') && parsedUrl.searchParams.has('includeArchived')
        ).toBe(false);

        const items = archived
          ? [archivedTask]
          : includeArchived
            ? [activeTask, archivedTask]
            : [activeTask];

        return jsonResponse({
          success: true,
          data: {
            items,
            meta: {
              page,
              pageSize: 20,
              total: 25,
              totalPages: 2,
              hasNextPage: page === 1,
              hasPreviousPage: page === 2,
            },
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    document.documentElement.classList.add('dark');
    renderTasksApp('/workspace/tasks');

    expect((await screen.findAllByText('Draft Media Plan')).length).toBeGreaterThan(0);

    // Search
    fireEvent.change(screen.getByPlaceholderText(/search title, description, customer, or enquiry/i), {
      target: { value: 'Kickoff' },
    });
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('search=Kickoff') && u.includes('page=1'))).toBe(
        true
      );
    });

    // Status filter includes all 4 backend statuses
    const statusSelect = screen.getByLabelText(/task status filter/i);
    for (const status of TASK_STATUS_VALUES) {
      expect(
        within(statusSelect).getByRole('option', { name: new RegExp(status.replace('_', ' '), 'i') })
      ).toBeInTheDocument();
    }
    fireEvent.change(statusSelect, { target: { value: 'COMPLETED' } });
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('status=COMPLETED'))).toBe(true);
    });

    // Priority filter includes all 4 backend priorities
    const prioritySelect = screen.getByLabelText(/task priority filter/i);
    for (const priority of TASK_PRIORITY_VALUES) {
      expect(within(prioritySelect).getByRole('option', { name: new RegExp(priority, 'i') })).toBeInTheDocument();
    }
    fireEvent.change(prioritySelect, { target: { value: 'URGENT' } });
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('priority=URGENT'))).toBe(true);
    });

    // Customer & Enquiry filters
    await waitFor(() => {
      expect(
        within(screen.getByLabelText(/task customer filter/i)).getByRole('option', {
          name: /kolawole adeyemi/i,
        })
      ).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/task customer filter/i), {
      target: { value: 'cust_1' },
    });
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('customerId=cust_1'))).toBe(true);
    });

    fireEvent.change(screen.getByLabelText(/task enquiry filter/i), {
      target: { value: 'enq_1' },
    });
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('enquiryId=enq_1'))).toBe(true);
    });

    // Assignee filter ("Assigned to me")
    fireEvent.change(screen.getByLabelText(/task assignee filter/i), {
      target: { value: 'me' },
    });
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('assigneeId=usr_1'))).toBe(true);
    });

    // Archive visibility: includeArchived -> archived
    fireEvent.change(screen.getByLabelText(/task archive visibility filter/i), {
      target: { value: 'all' },
    });
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('includeArchived=true'))).toBe(true);
    });
    expect((await screen.findAllByText('Archived Kickoff Checklist')).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/task archive visibility filter/i), {
      target: { value: 'archived' },
    });
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('archived=true'))).toBe(true);
    });

    // Sort by priority desc
    fireEvent.change(screen.getByLabelText(/sort tasks/i), {
      target: { value: 'priority:desc' },
    });
    await waitFor(() => {
      expect(
        requestedTaskUrls.some((u) => u.includes('sortBy=priority') && u.includes('sortOrder=desc'))
      ).toBe(true);
    });

    // Next page
    fireEvent.click(screen.getByRole('button', { name: /^next$/i }));
    await waitFor(() => {
      expect(requestedTaskUrls.some((u) => u.includes('page=2'))).toBe(true);
    });
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();

    // Navigate to detail and back preserves query params
    const detailLinks = screen.getAllByRole('link', { name: /archived kickoff checklist/i });
    fireEvent.click(detailLinks[0]);
    expect(
      await screen.findByRole('heading', { level: 1, name: /archived kickoff checklist/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /back to tasks/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /^tasks$/i })).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByLabelText(/task status filter/i)).toHaveValue('COMPLETED');
    expect(screen.getByLabelText(/task priority filter/i)).toHaveValue('URGENT');
    expect(screen.getByLabelText(/task customer filter/i)).toHaveValue('cust_1');
    expect(screen.getByLabelText(/task enquiry filter/i)).toHaveValue('enq_1');
    expect(screen.getByLabelText(/task assignee filter/i)).toHaveValue('me');
    expect(screen.getByLabelText(/task archive visibility filter/i)).toHaveValue('archived');
    expect(screen.getByLabelText(/sort tasks/i)).toHaveValue('priority:desc');
  });

  it('creates a task with enquiry customer-inheritance, conflict blocking, assignee selection, Africa/Lagos timezone conversion, server errors, duplicate submit lock, and cache invalidation', async () => {
    const activeCustomer1 = makeCustomer({ id: 'cust_1', name: 'Kolawole Adeyemi' });
    const activeCustomer2 = makeCustomer({ id: 'cust_2', name: 'Amaka Nwosu' });
    const archivedCustomer = makeCustomer({
      id: 'cust_arch',
      name: 'Archived Client Co',
      archivedAt: '2026-11-10T08:00:00.000Z',
    });

    const customerEnquiry = makeEnquiry({
      id: 'enq_cust_1',
      title: 'Retainer Proposal',
      customerId: 'cust_1',
      customer: {
        id: 'cust_1',
        name: 'Kolawole Adeyemi',
        companyName: 'Adeyemi Logistics',
        archivedAt: null,
      },
    });
    const prospectEnquiry = makeEnquiry({
      id: 'enq_prospect',
      title: 'New Lead Audit',
      customerId: null,
      customer: null,
      prospectName: 'Toluwanimi',
    });
    const archivedEnquiry = makeEnquiry({
      id: 'enq_arch',
      title: 'Archived Old Enquiry',
      archivedAt: '2026-11-10T08:00:00.000Z',
    });

    const createdTask = makeTask({
      id: 'task_new_1',
      customerId: 'cust_1',
      enquiryId: 'enq_cust_1',
      assigneeId: 'usr_1',
      title: 'Deliver Campaign Timeline',
      priority: 'URGENT',
      status: 'IN_PROGRESS',
      dueAt: '2026-11-25T14:30:00.000Z',
    });

    const postBodies: Array<Record<string, unknown>> = [];
    let resolveDelayedPost: ((res: Response) => void) | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url.startsWith('/api/v1/customers') && method === 'GET') {
        return jsonResponse({
          success: true,
          data: {
            items: [activeCustomer1, activeCustomer2, archivedCustomer],
            meta: {
              page: 1,
              pageSize: 100,
              total: 3,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          },
        });
      }
      if (url.startsWith('/api/v1/enquiries') && method === 'GET') {
        return jsonResponse({
          success: true,
          data: {
            items: [customerEnquiry, prospectEnquiry, archivedEnquiry],
            meta: {
              page: 1,
              pageSize: 100,
              total: 3,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            },
            currencyTotals: [],
          },
        });
      }
      if (url.startsWith('/api/v1/tasks') && method === 'GET' && !url.includes('task_new_1')) {
        return jsonResponse({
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
        });
      }
      if (url === '/api/v1/tasks' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        postBodies.push(body);
        if (postBodies.length === 1) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: 'LINK_MISMATCH',
                message: 'The selected customer and enquiry relationships do not match.',
              },
            },
            400
          );
        }
        if (postBodies.length === 2) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Invalid request data provided.',
                details: {
                  title: ['Title contains disallowed characters.'],
                },
              },
            },
            400
          );
        }
        return new Promise<Response>((resolve) => {
          resolveDelayedPost = resolve;
        });
      }
      if (url === '/api/v1/tasks/task_new_1' && method === 'GET') {
        return jsonResponse({ success: true, data: createdTask }, 200);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    const { queryClient } = renderTasksApp('/workspace/tasks');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    fireEvent.click(await screen.findByRole('button', { name: /add task/i }));
    const dialog = await screen.findByRole('dialog', { name: /add task/i });

    // Assignee offers only Unassigned and Assign to me (Adaeze Okafor)
    const assigneeSelect = within(dialog).getByLabelText(/assignee/i);
    const assigneeOptions = within(assigneeSelect).getAllByRole('option');
    expect(assigneeOptions).toHaveLength(2);
    expect(assigneeOptions[0]).toHaveTextContent(/unassigned/i);
    expect(assigneeOptions[1]).toHaveTextContent(/assign to me \(adaeze okafor\)/i);

    // Archived customers & archived enquiries are excluded from assignment dropdowns
    const enquirySelect = within(dialog).getByLabelText(/linked enquiry/i);
    const customerSelect = within(dialog).getByLabelText(/linked customer/i);
    await waitFor(() => {
      expect(within(enquirySelect).getByRole('option', { name: /retainer proposal/i })).toBeInTheDocument();
      expect(within(customerSelect).getByRole('option', { name: /kolawole adeyemi/i })).toBeInTheDocument();
    });
    expect(within(enquirySelect).queryByRole('option', { name: /archived old enquiry/i })).not.toBeInTheDocument();
    expect(within(customerSelect).queryByRole('option', { name: /archived client co/i })).not.toBeInTheDocument();

    // Selecting prospect enquiry clears customerId and blocks forcing a customerId client-side
    fireEvent.change(within(dialog).getByLabelText(/task title/i), {
      target: { value: 'Deliver Campaign Timeline' },
    });
    fireEvent.change(enquirySelect, { target: { value: 'enq_prospect' } });
    expect(customerSelect).toHaveValue('');

    fireEvent.change(customerSelect, { target: { value: 'cust_2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /create task/i }));
    expect(
      await within(dialog).findByText(/prospect enquiry without a customer, so customer must remain unlinked/i)
    ).toBeInTheDocument();
    expect(postBodies).toHaveLength(0);

    // Selecting customer-owned enquiry automatically inherits/syncs customerId = cust_1
    fireEvent.change(enquirySelect, { target: { value: 'enq_cust_1' } });
    expect(customerSelect).toHaveValue('cust_1');

    // Fill status, priority, Africa/Lagos dueAt (15:30 WAT -> 14:30 UTC), and Assign to me
    fireEvent.change(within(dialog).getByLabelText(/^status$/i), {
      target: { value: 'IN_PROGRESS' },
    });
    fireEvent.change(within(dialog).getByLabelText(/^priority$/i), {
      target: { value: 'URGENT' },
    });
    fireEvent.change(within(dialog).getByLabelText(/due date & time/i), {
      target: { value: '2026-11-25T15:30' },
    });
    fireEvent.change(assigneeSelect, { target: { value: 'usr_1' } });

    // 1st POST returns 400 LINK_MISMATCH -> displayed cleanly
    fireEvent.click(within(dialog).getByRole('button', { name: /create task/i }));
    expect(
      await within(dialog).findByText(/selected customer and enquiry relationships do not match/i)
    ).toBeInTheDocument();
    expect(postBodies[0]).toEqual({
      title: 'Deliver Campaign Timeline',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      dueAt: '2026-11-25T14:30:00.000Z',
      customerId: 'cust_1',
      enquiryId: 'enq_cust_1',
      assigneeId: 'usr_1',
    });
    expect(postBodies[0]).not.toHaveProperty('businessId');
    expect(postBodies[0]).not.toHaveProperty('actorId');
    expect(postBodies[0]).not.toHaveProperty('userId');

    // 2nd POST returns 400 VALIDATION_ERROR field error
    fireEvent.click(within(dialog).getByRole('button', { name: /create task/i }));
    expect(
      await within(dialog).findByText(/title contains disallowed characters/i)
    ).toBeInTheDocument();

    // 3rd POST stays pending and blocks duplicate submissions
    fireEvent.click(within(dialog).getByRole('button', { name: /create task/i }));
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: /creating/i })).toBeDisabled();
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /creating/i }));
    expect(postBodies).toHaveLength(3);

    resolveDelayedPost!(jsonResponse({ success: true, data: createdTask }, 201));

    expect(
      await screen.findByRole('heading', { level: 1, name: /deliver campaign timeline/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/task "deliver campaign timeline" was created successfully/i)
    ).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.tasks.lists() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.activity.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.dashboard });
    expect(queryClient.getQueryData(crmKeys.tasks.detail('task_new_1'))).toEqual(createdTask);
  });

  it('handles detail invalid ID, 404, editing (clearing dueAt, preserving archived relationships), quick COMPLETED/reopen completedAt transitions, and soft archive/restore', async () => {
    let currentTask = makeTask({
      id: 'task_10',
      customerId: 'cust_arch_99',
      enquiryId: 'enq_arch_99',
      assigneeId: 'usr_1',
      customer: {
        id: 'cust_arch_99',
        name: 'Archived Client Ltd',
        companyName: 'Archived Holdings',
        archivedAt: '2026-11-10T10:00:00.000Z',
      },
      enquiry: {
        id: 'enq_arch_99',
        title: 'Archived Brand Pitch',
        status: 'QUOTATION_SENT',
        customerId: 'cust_arch_99',
        archivedAt: '2026-11-12T10:00:00.000Z',
      },
      title: 'Finalize Launch Deck',
      description: 'Original checklist',
      status: 'IN_PROGRESS',
      priority: 'MEDIUM',
      dueAt: '2026-11-25T14:30:00.000Z', // 15:30 Africa/Lagos
      completedAt: null,
      archivedAt: null,
    });

    const requests: Array<{ method: string; url: string; body?: Record<string, unknown> }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url.startsWith('/api/v1/customers') && method === 'GET') {
        return jsonResponse({
          success: true,
          data: {
            items: [makeCustomer({ id: 'cust_1', name: 'Active Client' })],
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
      if (url.startsWith('/api/v1/enquiries') && method === 'GET') {
        return jsonResponse({
          success: true,
          data: {
            items: [makeEnquiry({ id: 'enq_1', title: 'Active Enquiry' })],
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
      if (url === '/api/v1/tasks/missing_999' && method === 'GET') {
        return jsonResponse(
          { success: false, error: { code: 'TASK_NOT_FOUND', message: 'Task not found.' } },
          404
        );
      }
      if (url === '/api/v1/tasks/task_10' && method === 'GET') {
        return jsonResponse({ success: true, data: currentTask }, 200);
      }
      if (url === '/api/v1/tasks/task_10' && method === 'PATCH') {
        requests.push({ method, url, body });
        const nextStatus = (body?.status as TaskDto['status'] | undefined) ?? currentTask.status;
        const nextCompletedAt =
          nextStatus === 'COMPLETED' && currentTask.status !== 'COMPLETED'
            ? '2026-11-21T15:00:00.000Z'
            : currentTask.status === 'COMPLETED' && nextStatus !== 'COMPLETED'
              ? null
              : currentTask.completedAt;

        currentTask = {
          ...currentTask,
          ...(typeof body?.title === 'string' ? { title: body.title } : {}),
          ...(body?.description !== undefined ? { description: body.description as string | null } : {}),
          ...(body?.dueAt !== undefined ? { dueAt: body.dueAt as string | null } : {}),
          ...(body?.assigneeId !== undefined
            ? {
                assigneeId: body.assigneeId as string | null,
                assignee: body.assigneeId ? sampleSession.user : null,
              }
            : {}),
          ...(body?.priority !== undefined ? { priority: body.priority as TaskDto['priority'] } : {}),
          status: nextStatus,
          completedAt: nextCompletedAt,
          ...(body?.archived === true
            ? { archivedAt: '2026-11-21T16:00:00.000Z' }
            : body?.archived === false
              ? { archivedAt: null }
              : {}),
          updatedAt: '2026-11-21T16:05:00.000Z',
        };

        return jsonResponse({ success: true, data: currentTask }, 200);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    // 1. Invalid ID
    const invalidRender = renderTasksApp('/workspace/tasks/invalid id!!');
    expect(await screen.findByText(/invalid task identifier/i)).toBeInTheDocument();
    invalidRender.unmount();

    // 2. 404 TASK_NOT_FOUND
    const notFoundRender = renderTasksApp('/workspace/tasks/missing_999');
    expect(await screen.findByText(/task could not be found/i)).toBeInTheDocument();
    notFoundRender.unmount();

    // 3. Valid detail page
    const { queryClient } = renderTasksApp('/workspace/tasks/task_10');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    expect(
      await screen.findByRole('heading', { level: 1, name: /finalize launch deck/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Archived Client Ltd')).toBeInTheDocument();
    expect(screen.getByText('Archived Brand Pitch')).toBeInTheDocument();
    expect(screen.getByText(/not completed/i)).toBeInTheDocument();

    // Edit title, clear dueAt -> null, switch assignee -> Unassigned, preserve archived customer & enquiry
    fireEvent.click(screen.getByRole('button', { name: /edit task/i }));
    const editDialog = await screen.findByRole('dialog', { name: /edit task/i });
    expect(within(editDialog).getByLabelText(/due date & time/i)).toHaveValue('2026-11-25T15:30');
    expect(within(editDialog).getByText(/currently linked enquiry is archived/i)).toBeInTheDocument();
    expect(within(editDialog).getByText(/currently linked customer is archived/i)).toBeInTheDocument();

    fireEvent.change(within(editDialog).getByLabelText(/task title/i), {
      target: { value: 'Finalize Launch Deck V2' },
    });
    fireEvent.change(within(editDialog).getByLabelText(/due date & time/i), {
      target: { value: '' },
    });
    fireEvent.change(within(editDialog).getByLabelText(/assignee/i), {
      target: { value: '' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /edit task/i })).not.toBeInTheDocument();
    });

    expect(requests[0].body).toEqual({
      title: 'Finalize Launch Deck V2',
      dueAt: null,
      assigneeId: null,
    });
    expect(requests[0].body).not.toHaveProperty('customerId');
    expect(requests[0].body).not.toHaveProperty('enquiryId');
    expect(screen.getByText(/no due date/i)).toBeInTheDocument();

    // Quick status -> COMPLETED sets completedAt; moving back to OPEN clears completedAt
    const workflowSection = screen.getByRole('region', {
      name: /task status and priority management/i,
    });
    fireEvent.change(within(workflowSection).getByLabelText(/task status/i), {
      target: { value: 'COMPLETED' },
    });
    fireEvent.change(within(workflowSection).getByLabelText(/task priority/i), {
      target: { value: 'URGENT' },
    });
    fireEvent.click(within(workflowSection).getByRole('button', { name: /update task/i }));

    expect(await screen.findByText(/task updated \(completed · urgent\)/i)).toBeInTheDocument();
    expect(requests[1].body).toEqual({ status: 'COMPLETED', priority: 'URGENT' });
    expect(screen.queryByText(/not completed/i)).not.toBeInTheDocument();

    fireEvent.change(within(workflowSection).getByLabelText(/task status/i), {
      target: { value: 'OPEN' },
    });
    fireEvent.click(within(workflowSection).getByRole('button', { name: /update task/i }));
    expect(await screen.findByText(/task updated \(open · urgent\)/i)).toBeInTheDocument();
    expect(screen.getByText(/not completed/i)).toBeInTheDocument();

    // Archive via ConfirmDialog (never DELETE) and Restore
    fireEvent.click(screen.getByRole('button', { name: /archive task/i }));
    const archiveDialog = await screen.findByRole('alertdialog', {
      name: /archive "finalize launch deck v2"/i,
    });
    fireEvent.click(within(archiveDialog).getByRole('button', { name: /archive task/i }));

    expect(
      await screen.findByText(/task "finalize launch deck v2" has been archived/i)
    ).toBeInTheDocument();
    expect(requests[3]).toEqual({
      method: 'PATCH',
      url: '/api/v1/tasks/task_10',
      body: { archived: true },
    });
    expect(requests.every((r) => r.method !== 'DELETE')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /restore task/i }));
    const restoreDialog = await screen.findByRole('alertdialog', {
      name: /restore "finalize launch deck v2"/i,
    });
    fireEvent.click(within(restoreDialog).getByRole('button', { name: /restore task/i }));

    expect(
      await screen.findByText(/task "finalize launch deck v2" has been restored/i)
    ).toBeInTheDocument();
    expect(requests[4].body).toEqual({ archived: false });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.tasks.lists() });
  });

  it('supports responsive layouts across 320px/768px/1024px/1440px and dark mode without errors', async () => {
    const sample = makeTask({ id: 'task_resp', title: 'Audit Social Media Ad Copy' });

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: sampleSession }, 200));
      }
      if (url.startsWith('/api/v1/customers') || url.startsWith('/api/v1/enquiries')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              items: [],
              meta: {
                page: 1,
                pageSize: 100,
                total: 0,
                totalPages: 0,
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
              items: [sample],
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
      throw new Error(`Unexpected fetch: ${url}`);
    });

    document.documentElement.classList.add('dark');

    for (const width of [320, 768, 1024, 1440]) {
      Object.defineProperty(window, 'innerWidth', {
        writable: true,
        configurable: true,
        value: width,
      });

      const view = renderTasksApp('/workspace/tasks');
      expect((await screen.findAllByText('Audit Social Media Ad Copy')).length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: /add task/i })).toBeInTheDocument();
      view.unmount();
    }
  });
});
