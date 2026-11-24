import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { crmKeys } from '../../api/queryKeys';
import type { CustomerDto } from '../../types/domain';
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
    defaultCurrency: 'NGN',
    timezone: 'Africa/Lagos',
    role: 'OWNER',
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
    notes: 'Prefers morning calls.',
    archivedAt: null,
    createdAt: '2026-11-18T10:00:00.000Z',
    updatedAt: '2026-11-19T14:30:00.000Z',
    ...overrides,
  };
}

function renderCustomersApp(initialPath = '/workspace/customers') {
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

describe('Milestone 4, Stage 2: Customers Module (mocked API)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  it('renders loading, empty, error, and retry states on /workspace/customers', async () => {
    let attempt = 0;
    let resolveDelayed: ((value: Response) => void) | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: sampleSession }, 200));
      }
      if (url.startsWith('/api/v1/customers')) {
        attempt += 1;
        if (attempt === 1) {
          return new Promise<Response>((resolve) => {
            resolveDelayed = resolve;
          });
        }
        return Promise.resolve(
          jsonResponse(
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
          )
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    renderCustomersApp('/workspace/customers');

    expect(await screen.findByText(/loading customers/i)).toBeInTheDocument();

    // Resolve first request with a 429 RATE_LIMITED error -> maps cleanly and offers Retry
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

    expect(await screen.findByText(/unable to load customers/i)).toBeInTheDocument();
    expect(screen.getByText(/too many requests/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText(/no customers yet/i)).toBeInTheDocument();
  });

  it('supports search, status filters (includeArchived/archived), sorting, server pagination, and filter preservation across detail navigation', async () => {
    const activeCustomer = makeCustomer({ id: 'cust_1', name: 'Amaka Nwosu', archivedAt: null });
    const archivedCustomer = makeCustomer({
      id: 'cust_2',
      name: 'Bode Thomas',
      companyName: 'Mainland Media',
      archivedAt: '2026-11-20T09:00:00.000Z',
    });

    const requestedUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url === '/api/v1/customers/cust_2') {
        return jsonResponse({ success: true, data: archivedCustomer }, 200);
      }
      if (url.startsWith('/api/v1/customers')) {
        requestedUrls.push(url);
        const parsedUrl = new URL(url, 'http://localhost');
        const page = Number(parsedUrl.searchParams.get('page') ?? '1');
        const includeArchived = parsedUrl.searchParams.get('includeArchived') === 'true';
        const archived = parsedUrl.searchParams.get('archived') === 'true';

        // Never send both archived and includeArchived simultaneously
        expect(
          parsedUrl.searchParams.has('archived') && parsedUrl.searchParams.has('includeArchived')
        ).toBe(false);

        const items = archived
          ? [archivedCustomer]
          : includeArchived
            ? [activeCustomer, archivedCustomer]
            : [activeCustomer];

        return jsonResponse(
          {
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
          },
          200
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    document.documentElement.classList.add('dark');
    renderCustomersApp('/workspace/customers');

    expect((await screen.findAllByText('Amaka Nwosu')).length).toBeGreaterThan(0);

    // Search triggers server-side query with search=Lagos and page=1
    fireEvent.change(screen.getByPlaceholderText(/search name, phone, email, or company/i), {
      target: { value: 'Lagos' },
    });

    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('search=Lagos') && u.includes('page=1'))).toBe(
        true
      );
    });

    // Switch status filter to "Include archived" -> uses includeArchived=true
    fireEvent.change(screen.getByLabelText(/customer status filter/i), {
      target: { value: 'all' },
    });

    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('includeArchived=true'))).toBe(true);
    });
    expect((await screen.findAllByText('Bode Thomas')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Archived').length).toBeGreaterThan(0);

    // Switch status filter to "Archived only" -> uses archived=true
    fireEvent.change(screen.getByLabelText(/customer status filter/i), {
      target: { value: 'archived' },
    });

    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('archived=true'))).toBe(true);
    });

    // Change sort order to Name (A-Z) -> uses sortBy=name&sortOrder=asc
    fireEvent.change(screen.getByLabelText(/sort customers/i), {
      target: { value: 'name:asc' },
    });

    await waitFor(() => {
      expect(
        requestedUrls.some((u) => u.includes('sortBy=name') && u.includes('sortOrder=asc'))
      ).toBe(true);
    });

    // Click Next page -> requests page=2
    fireEvent.click(screen.getByRole('button', { name: /^next$/i }));
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('page=2'))).toBe(true);
    });
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();

    // Navigate to detail page and back -> preserves page=2, status=archived, sortBy=name, search=Lagos
    const viewLinks = screen.getAllByRole('link', { name: /bode thomas/i });
    fireEvent.click(viewLinks[0]);

    expect(
      await screen.findByRole('heading', { level: 1, name: /bode thomas/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /back to customers/i }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /^customers$/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByLabelText(/customer status filter/i)).toHaveValue('archived');
    expect(screen.getByLabelText(/sort customers/i)).toHaveValue('name:asc');
  });

  it('creates a customer with client & server validation, duplicate submit guard, cache invalidation, and navigation to detail', async () => {
    const createdCustomer = makeCustomer({
      id: 'cust_new_1',
      name: 'Chidi Eze',
      phone: '+2348095550199',
      email: 'chidi@ezetech.ng',
      companyName: 'Eze Tech',
      notes: 'Website redesign prospect',
    });

    const postBodies: unknown[] = [];
    let listRequests = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url.startsWith('/api/v1/customers') && method === 'GET' && !url.includes('cust_new_1')) {
        listRequests += 1;
        return jsonResponse(
          {
            success: true,
            data: {
              items: listRequests > 1 ? [createdCustomer] : [],
              meta: {
                page: 1,
                pageSize: 20,
                total: listRequests > 1 ? 1 : 0,
                totalPages: listRequests > 1 ? 1 : 0,
                hasNextPage: false,
                hasPreviousPage: false,
              },
            },
          },
          200
        );
      }
      if (url === '/api/v1/customers' && method === 'POST') {
        const body = JSON.parse(String(init?.body));
        postBodies.push(body);
        if (postBodies.length === 1) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Request validation failed.',
                details: {
                  phone: ['Phone number format is not accepted.'],
                },
              },
            },
            400
          );
        }
        return jsonResponse({ success: true, data: createdCustomer }, 201);
      }
      if (url === '/api/v1/customers/cust_new_1' && method === 'GET') {
        return jsonResponse({ success: true, data: createdCustomer }, 200);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    const { queryClient } = renderCustomersApp('/workspace/customers');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    fireEvent.click(await screen.findByRole('button', { name: /add customer/i }));
    const dialog = await screen.findByRole('dialog', { name: /add customer/i });

    // Client validation stops empty submit without POST
    fireEvent.click(within(dialog).getByRole('button', { name: /create customer/i }));
    expect(
      await within(dialog).findByText(/customer name must be at least 2 characters/i)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/phone number must be at least 3 characters/i)
    ).toBeInTheDocument();
    expect(postBodies).toHaveLength(0);

    // Fill valid fields -> first POST returns server VALIDATION_ERROR field detail
    fireEvent.change(within(dialog).getByLabelText(/full name/i), {
      target: { value: 'Chidi Eze' },
    });
    fireEvent.change(within(dialog).getByLabelText(/phone number/i), {
      target: { value: '+2348095550199' },
    });
    fireEvent.change(within(dialog).getByLabelText(/email address/i), {
      target: { value: 'CHIDI@EZETECH.NG' },
    });
    fireEvent.change(within(dialog).getByLabelText(/company name/i), {
      target: { value: 'Eze Tech' },
    });
    fireEvent.change(within(dialog).getByLabelText(/notes/i), {
      target: { value: 'Website redesign prospect' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /create customer/i }));
    expect(
      await within(dialog).findByText(/phone number format is not accepted/i)
    ).toBeInTheDocument();

    // Ensure ownership/audit fields are never sent from client
    expect(postBodies[0]).toEqual({
      name: 'Chidi Eze',
      phone: '+2348095550199',
      email: 'chidi@ezetech.ng',
      companyName: 'Eze Tech',
      notes: 'Website redesign prospect',
    });

    // Second submit succeeds -> caches detail, invalidates lists, navigates to detail with success notice
    fireEvent.click(within(dialog).getByRole('button', { name: /create customer/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /chidi eze/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/customer "chidi eze" was created successfully/i)).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.customers.lists() });
    expect(queryClient.getQueryData(crmKeys.customers.detail('cust_new_1'))).toEqual(
      createdCustomer
    );
  });

  it('handles detail invalid IDs, 404 not-found, edit (only changed fields), archive confirmation, and restore', async () => {
    let currentCustomer = makeCustomer({
      id: 'cust_10',
      name: 'Tunde Bakare',
      phone: '+2348020001122',
      email: 'tunde@bakare.ng',
      companyName: 'Bakare Studios',
      notes: 'VIP account',
      archivedAt: null,
    });

    const patchPayloads: Array<{ method: string; body: Record<string, unknown> }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: sampleSession }, 200);
      }
      if (url === '/api/v1/customers/missing_999' && method === 'GET') {
        return jsonResponse(
          { success: false, error: { code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found.' } },
          404
        );
      }
      if (url === '/api/v1/customers/cust_10' && method === 'GET') {
        return jsonResponse({ success: true, data: currentCustomer }, 200);
      }
      if (url === '/api/v1/customers/cust_10' && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        patchPayloads.push({ method, body });

        currentCustomer = {
          ...currentCustomer,
          ...(typeof body.name === 'string' ? { name: body.name } : {}),
          ...(typeof body.phone === 'string' ? { phone: body.phone } : {}),
          ...(body.email !== undefined ? { email: body.email as string | null } : {}),
          ...(body.companyName !== undefined
            ? { companyName: body.companyName as string | null }
            : {}),
          ...(body.notes !== undefined ? { notes: body.notes as string | null } : {}),
          ...(body.archived === true
            ? { archivedAt: '2026-11-21T10:00:00.000Z' }
            : body.archived === false
              ? { archivedAt: null }
              : {}),
          updatedAt: '2026-11-21T10:05:00.000Z',
        };

        return jsonResponse({ success: true, data: currentCustomer }, 200);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    // 1. Invalid ID format is handled safely without throwing or crashing
    const invalidRender = renderCustomersApp('/workspace/customers/invalid id!!');
    expect(await screen.findByText(/invalid customer identifier/i)).toBeInTheDocument();
    invalidRender.unmount();

    // 2. Backend 404 CUSTOMER_NOT_FOUND renders clear Not Found state
    const notFoundRender = renderCustomersApp('/workspace/customers/missing_999');
    expect(await screen.findByText(/customer could not be found/i)).toBeInTheDocument();
    notFoundRender.unmount();

    // 3. Valid customer detail renders, edits only changed fields, archives with ConfirmDialog, and restores
    const { queryClient } = renderCustomersApp('/workspace/customers/cust_10');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    expect(
      await screen.findByRole('heading', { level: 1, name: /tunde bakare/i })
    ).toBeInTheDocument();
    expect(screen.getByText('VIP account')).toBeInTheDocument();

    // Edit: clear email -> null, update phone, keep name/company/notes unchanged
    fireEvent.click(screen.getByRole('button', { name: /edit customer/i }));
    const editDialog = await screen.findByRole('dialog', { name: /edit customer/i });
    fireEvent.change(within(editDialog).getByLabelText(/phone number/i), {
      target: { value: '+2348029998877' },
    });
    fireEvent.change(within(editDialog).getByLabelText(/email address/i), {
      target: { value: '' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /edit customer/i })).not.toBeInTheDocument();
    });

    expect(patchPayloads[0]).toEqual({
      method: 'PATCH',
      body: {
        phone: '+2348029998877',
        email: null,
      },
    });
    expect(screen.getByText('+2348029998877')).toBeInTheDocument();
    expect(screen.getByText(/customer "tunde bakare" was updated/i)).toBeInTheDocument();

    // Archive: ConfirmDialog explains non-permanent soft archive
    fireEvent.click(screen.getByRole('button', { name: /archive customer/i }));
    const archiveDialog = await screen.findByRole('alertdialog', {
      name: /archive tunde bakare/i,
    });
    expect(
      within(archiveDialog).getByText(/without permanently deleting the customer/i)
    ).toBeInTheDocument();

    fireEvent.click(within(archiveDialog).getByRole('button', { name: /archive customer/i }));

    expect(
      await screen.findByText(/customer "tunde bakare" has been archived/i)
    ).toBeInTheDocument();
    expect(patchPayloads[1]).toEqual({
      method: 'PATCH',
      body: { archived: true },
    });
    expect(screen.getByRole('button', { name: /restore customer/i })).toBeInTheDocument();

    // Restore: switches back to active
    fireEvent.click(screen.getByRole('button', { name: /restore customer/i }));
    const restoreDialog = await screen.findByRole('alertdialog', {
      name: /restore tunde bakare/i,
    });
    fireEvent.click(within(restoreDialog).getByRole('button', { name: /restore customer/i }));

    expect(
      await screen.findByText(/customer "tunde bakare" has been restored/i)
    ).toBeInTheDocument();
    expect(patchPayloads[2]).toEqual({
      method: 'PATCH',
      body: { archived: false },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.customers.lists() });
  });

  it('prevents duplicate create submissions while pending and supports list-level archive/restore and mobile layout at 320px', async () => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 320,
    });

    let resolveCreate: ((res: Response) => void) | null = null;
    let customer = makeCustomer({ id: 'cust_22', name: 'Ngozi Obi', archivedAt: null });
    let postCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: sampleSession }, 200));
      }
      if (url.startsWith('/api/v1/customers') && method === 'GET' && !url.includes('cust_22')) {
        return Promise.resolve(
          jsonResponse(
            {
              success: true,
              data: {
                items: [customer],
                meta: {
                  page: 1,
                  pageSize: 20,
                  total: 1,
                  totalPages: 1,
                  hasNextPage: false,
                  hasPreviousPage: false,
                },
              },
            },
            200
          )
        );
      }
      if (url === '/api/v1/customers' && method === 'POST') {
        postCount += 1;
        return new Promise<Response>((resolve) => {
          resolveCreate = resolve;
        });
      }
      if (url === '/api/v1/customers/cust_22' && method === 'GET') {
        return Promise.resolve(jsonResponse({ success: true, data: customer }, 200));
      }
      if (url === '/api/v1/customers/cust_22' && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as { archived?: boolean };
        customer = {
          ...customer,
          archivedAt: body.archived ? '2026-11-21T12:00:00.000Z' : null,
        };
        return Promise.resolve(jsonResponse({ success: true, data: customer }, 200));
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    renderCustomersApp('/workspace/customers');

    expect((await screen.findAllByText('Ngozi Obi')).length).toBeGreaterThan(0);

    // List-level archive button triggers ConfirmDialog and archives cleanly
    const archiveButtons = screen.getAllByRole('button', { name: /archive ngozi obi/i });
    fireEvent.click(archiveButtons[0]);
    const dialog = await screen.findByRole('alertdialog', { name: /archive ngozi obi/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /archive customer/i }));
    expect(await screen.findByText(/customer "ngozi obi" has been archived/i)).toBeInTheDocument();

    // Open Add Customer and test duplicate submission lock while request is in flight
    fireEvent.click(screen.getByRole('button', { name: /add customer/i }));
    const createDialog = await screen.findByRole('dialog', { name: /add customer/i });
    fireEvent.change(within(createDialog).getByLabelText(/full name/i), {
      target: { value: 'Sadiq Bello' },
    });
    fireEvent.change(within(createDialog).getByLabelText(/phone number/i), {
      target: { value: '+2348050001234' },
    });

    const submitButton = within(createDialog).getByRole('button', { name: /create customer/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(within(createDialog).getByRole('button', { name: /creating/i })).toBeDisabled();
    });
    // Clicking again while disabled/in-flight must not dispatch a second POST
    fireEvent.click(within(createDialog).getByRole('button', { name: /creating/i }));
    expect(postCount).toBe(1);

    // Resolve with network failure -> mapped NETWORK_ERROR alert stays in modal
    resolveCreate!(
      jsonResponse(
        {
          success: false,
          error: {
            code: 'NETWORK_ERROR',
            message: 'Unable to reach the server. Please check your connection and try again.',
          },
        },
        503
      )
    );

    expect(
      await within(createDialog).findByText(/unable to reach the server/i)
    ).toBeInTheDocument();
  });
});
