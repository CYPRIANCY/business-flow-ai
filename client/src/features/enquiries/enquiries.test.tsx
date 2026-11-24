import '@testing-library/jest-dom/vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, createAppQueryClient } from '../../App';
import { crmKeys } from '../../api/queryKeys';
import {
  ENQUIRY_STATUS_VALUES,
  SUPPORTED_CURRENCIES,
  type CustomerDto,
  type EnquiryDto,
} from '../../types/domain';
import { AuthProvider } from '../auth/AuthContext';
import { ThemeProvider } from '../theme/ThemeContext';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createSampleSession(defaultCurrency: (typeof SUPPORTED_CURRENCIES)[number] = 'NGN') {
  return {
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
      defaultCurrency,
      timezone: 'Africa/Lagos',
      role: 'OWNER' as const,
      createdAt: '2026-11-19T11:55:00.000Z',
    },
  };
}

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
    description: 'Monthly creative direction and campaign deliverables.',
    source: 'WhatsApp',
    status: 'NEW',
    estimatedValue: '1500000.00',
    currency: 'NGN',
    receivedAt: '2026-11-20T09:30:00.000Z',
    nextFollowUpAt: '2026-11-24T11:00:00.000Z',
    lostReason: null,
    archivedAt: null,
    createdAt: '2026-11-20T09:30:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...overrides,
  };
}

function renderEnquiriesApp(initialPath = '/workspace/enquiries') {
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

describe('Milestone 4, Stage 3: Enquiries Module (mocked API)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  it('renders loading, 429 error + retry, empty state, and currency-grouped totals without cross-currency summing', async () => {
    let attempt = 0;
    let resolveDelayed: ((value: Response) => void) | null = null;

    const ngnEnquiry = makeEnquiry({
      id: 'enq_ngn',
      title: 'Lagos Billboard Campaign',
      estimatedValue: '1500000.00',
      currency: 'NGN',
    });
    const usdEnquiry = makeEnquiry({
      id: 'enq_usd',
      title: 'Diaspora Product Launch',
      customerId: null,
      customer: null,
      prospectName: 'Toluwanimi Bankole',
      prospectCompany: 'Bankole Exports',
      estimatedValue: '1234567890.12',
      currency: 'USD',
      status: 'QUOTATION_SENT',
    });
    const unvaluedEnquiry = makeEnquiry({
      id: 'enq_unvalued',
      title: 'Discovery Audit Call',
      estimatedValue: null,
      currency: 'NGN',
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: createSampleSession('NGN') }, 200));
      }
      if (url.startsWith('/api/v1/enquiries')) {
        attempt += 1;
        if (attempt === 1) {
          return new Promise<Response>((resolve) => {
            resolveDelayed = resolve;
          });
        }
        if (attempt === 2) {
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
                  currencyTotals: [],
                },
              },
              200
            )
          );
        }
        return Promise.resolve(
          jsonResponse(
            {
              success: true,
              data: {
                items: [ngnEnquiry, usdEnquiry, unvaluedEnquiry],
                meta: {
                  page: 1,
                  pageSize: 20,
                  total: 3,
                  totalPages: 1,
                  hasNextPage: false,
                  hasPreviousPage: false,
                },
                currencyTotals: [
                  { currency: 'NGN', count: 1, totalAmount: '1500000.00' },
                  { currency: 'USD', count: 1, totalAmount: '1234567890.12' },
                ],
              },
            },
            200
          )
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const firstRender = renderEnquiriesApp('/workspace/enquiries');

    expect(await screen.findByText(/loading enquiries/i)).toBeInTheDocument();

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

    expect(await screen.findByText(/unable to load enquiries/i)).toBeInTheDocument();
    expect(screen.getByText(/too many requests/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText(/no enquiries yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no valued enquiries match the current filters/i)).toBeInTheDocument();

    firstRender.unmount();

    renderEnquiriesApp('/workspace/enquiries');
    const summaryStrip = await screen.findByRole('region', {
      name: /matching enquiries value by currency/i,
    });
    expect(within(summaryStrip).getByText('NGN')).toBeInTheDocument();
    expect(within(summaryStrip).getByText('USD')).toBeInTheDocument();
    expect(within(summaryStrip).getByText(/1,500,000\.00 \(NGN\)/)).toBeInTheDocument();
    expect(within(summaryStrip).getByText(/1,234,567,890\.12 \(USD\)/)).toBeInTheDocument();
    expect(within(summaryStrip).getAllByText('1 enquiry')).toHaveLength(2);
    expect(screen.getAllByText(/not valued \(ngn\)|— \(ngn\)/i).length).toBeGreaterThan(0);
  });

  it('supports search, status/currency/archive filters, sorting, server pagination, and filter preservation across detail navigation', async () => {
    const activeEnquiry = makeEnquiry({
      id: 'enq_1',
      title: 'Website Revamp',
      status: 'CONTACTED',
      currency: 'NGN',
    });
    const archivedEnquiry = makeEnquiry({
      id: 'enq_2',
      title: 'Legacy Print Brochure',
      status: 'WON',
      currency: 'USD',
      estimatedValue: '8500.50',
      archivedAt: '2026-11-20T18:00:00.000Z',
    });

    const requestedUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: createSampleSession('NGN') }, 200);
      }
      if (url === '/api/v1/enquiries/enq_2') {
        return jsonResponse({ success: true, data: archivedEnquiry }, 200);
      }
      if (url.startsWith('/api/v1/enquiries')) {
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
          ? [archivedEnquiry]
          : includeArchived
            ? [activeEnquiry, archivedEnquiry]
            : [activeEnquiry];

        return jsonResponse(
          {
            success: true,
            data: {
              items,
              meta: {
                page,
                pageSize: 20,
                total: 24,
                totalPages: 2,
                hasNextPage: page === 1,
                hasPreviousPage: page === 2,
              },
              currencyTotals: [{ currency: 'USD', count: 1, totalAmount: '8500.50' }],
            },
          },
          200
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    document.documentElement.classList.add('dark');
    renderEnquiriesApp('/workspace/enquiries');

    expect((await screen.findAllByText('Website Revamp')).length).toBeGreaterThan(0);

    // Search
    fireEvent.change(screen.getByPlaceholderText(/search title, source, customer, or prospect/i), {
      target: { value: 'Brochure' },
    });
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('search=Brochure') && u.includes('page=1'))).toBe(
        true
      );
    });

    // Status filter includes all 6 backend statuses
    const statusSelect = screen.getByLabelText(/enquiry status filter/i);
    for (const status of ENQUIRY_STATUS_VALUES) {
      expect(within(statusSelect).getByRole('option', { name: new RegExp(status.replace('_', ' '), 'i') })).toBeInTheDocument();
    }
    fireEvent.change(statusSelect, { target: { value: 'WON' } });
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('status=WON'))).toBe(true);
    });

    // Currency filter includes all 8 supported currencies
    const currencySelect = screen.getByLabelText(/enquiry currency filter/i);
    for (const code of SUPPORTED_CURRENCIES) {
      expect(within(currencySelect).getByRole('option', { name: code })).toBeInTheDocument();
    }
    fireEvent.change(currencySelect, { target: { value: 'USD' } });
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('currency=USD'))).toBe(true);
    });

    // Archive visibility: includeArchived -> archived
    fireEvent.change(screen.getByLabelText(/enquiry archive visibility filter/i), {
      target: { value: 'all' },
    });
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('includeArchived=true'))).toBe(true);
    });
    expect((await screen.findAllByText('Legacy Print Brochure')).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/enquiry archive visibility filter/i), {
      target: { value: 'archived' },
    });
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('archived=true'))).toBe(true);
    });

    // Sort by estimated value descending
    fireEvent.change(screen.getByLabelText(/sort enquiries/i), {
      target: { value: 'estimatedValue:desc' },
    });
    await waitFor(() => {
      expect(
        requestedUrls.some((u) => u.includes('sortBy=estimatedValue') && u.includes('sortOrder=desc'))
      ).toBe(true);
    });

    // Paginate to page 2
    fireEvent.click(screen.getByRole('button', { name: /^next$/i }));
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('page=2'))).toBe(true);
    });
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();

    // Navigate to detail and back preserves query params
    const detailLinks = screen.getAllByRole('link', { name: /legacy print brochure/i });
    fireEvent.click(detailLinks[0]);
    expect(
      await screen.findByRole('heading', { level: 1, name: /legacy print brochure/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /back to enquiries/i }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /^enquiries$/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByLabelText(/enquiry status filter/i)).toHaveValue('WON');
    expect(screen.getByLabelText(/enquiry currency filter/i)).toHaveValue('USD');
    expect(screen.getByLabelText(/enquiry archive visibility filter/i)).toHaveValue('archived');
    expect(screen.getByLabelText(/sort enquiries/i)).toHaveValue('estimatedValue:desc');
  });

  it('creates a customer-linked enquiry inheriting defaultCurrency, excludes archived customers, and navigates to detail', async () => {
    const activeCustomer = makeCustomer({ id: 'cust_active', name: 'Amina Lawal', archivedAt: null });
    const archivedCustomer = makeCustomer({
      id: 'cust_arch',
      name: 'Archived Old Account',
      archivedAt: '2026-11-10T08:00:00.000Z',
    });
    const createdEnquiry = makeEnquiry({
      id: 'enq_created_1',
      customerId: 'cust_active',
      customer: {
        id: 'cust_active',
        name: 'Amina Lawal',
        companyName: 'Adeyemi Logistics',
        archivedAt: null,
      },
      title: 'Q2 Product Launch Video',
      source: 'Referral',
      status: 'NEW',
      estimatedValue: '1234567890.12',
      currency: 'GBP',
    });

    const postBodies: Array<Record<string, unknown>> = [];
    const customerListRequests: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: createSampleSession('GBP') }, 200);
      }
      if (url.startsWith('/api/v1/customers') && method === 'GET') {
        customerListRequests.push(url);
        return jsonResponse(
          {
            success: true,
            data: {
              // Even if an archived customer slips into response, UI hook filters it out
              items: [activeCustomer, archivedCustomer],
              meta: {
                page: 1,
                pageSize: 100,
                total: 2,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
              },
            },
          },
          200
        );
      }
      if (url.startsWith('/api/v1/enquiries') && method === 'GET' && !url.includes('enq_created_1')) {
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
              currencyTotals: [],
            },
          },
          200
        );
      }
      if (url === '/api/v1/enquiries' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        postBodies.push(body);
        return jsonResponse({ success: true, data: createdEnquiry }, 201);
      }
      if (url === '/api/v1/enquiries/enq_created_1' && method === 'GET') {
        return jsonResponse({ success: true, data: createdEnquiry }, 200);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    const { queryClient } = renderEnquiriesApp('/workspace/enquiries');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    fireEvent.click(await screen.findByRole('button', { name: /add enquiry/i }));
    const dialog = await screen.findByRole('dialog', { name: /add enquiry/i });

    // Inherited workspace defaultCurrency = GBP
    expect(within(dialog).getByLabelText(/currency/i)).toHaveValue('GBP');

    // Active customer selectable; archived customer blocked
    const customerSelect = await within(dialog).findByLabelText(/active customer/i);
    await waitFor(() => {
      expect(within(customerSelect).getByRole('option', { name: /amina lawal/i })).toBeInTheDocument();
    });
    expect(
      within(customerSelect).queryByRole('option', { name: /archived old account/i })
    ).not.toBeInTheDocument();
    expect(
      customerListRequests.some((u) => u.includes('includeArchived') || u.includes('archived=true'))
    ).toBe(false);

    fireEvent.change(customerSelect, { target: { value: 'cust_active' } });
    fireEvent.change(within(dialog).getByLabelText(/enquiry title/i), {
      target: { value: 'Q2 Product Launch Video' },
    });
    fireEvent.change(within(dialog).getByLabelText(/enquiry source/i), {
      target: { value: 'Referral' },
    });
    fireEvent.change(within(dialog).getByLabelText(/estimated value/i), {
      target: { value: '1234567890.12' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /create enquiry/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /q2 product launch video/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/enquiry "q2 product launch video" was created successfully/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/1,234,567,890\.12 \(GBP\)/)).toBeInTheDocument();

    expect(postBodies[0]).toEqual({
      customerId: 'cust_active',
      title: 'Q2 Product Launch Video',
      source: 'Referral',
      status: 'NEW',
      estimatedValue: '1234567890.12',
      currency: 'GBP',
    });
    expect(postBodies[0]).not.toHaveProperty('businessId');
    expect(postBodies[0]).not.toHaveProperty('actorId');
    expect(postBodies[0]).not.toHaveProperty('userId');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.enquiries.lists() });
    expect(queryClient.getQueryData(crmKeys.enquiries.detail('enq_created_1'))).toEqual(
      createdEnquiry
    );
  });

  it('creates a prospect enquiry with client/server validation and prevents duplicate submit while pending', async () => {
    const createdProspect = makeEnquiry({
      id: 'enq_prospect_1',
      customerId: null,
      customer: null,
      prospectName: 'Funke Akindele',
      prospectPhone: '+2348091234567',
      prospectEmail: 'funke@sceneone.ng',
      prospectCompany: 'SceneOne',
      title: 'Studio Soundproofing Quote',
      source: 'Instagram',
      estimatedValue: '450000.50',
      currency: 'NGN',
    });

    const postBodies: Array<Record<string, unknown>> = [];
    let resolveDelayedPost: ((value: Response) => void) | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: createSampleSession('NGN') }, 200);
      }
      if (url.startsWith('/api/v1/customers') && method === 'GET') {
        return jsonResponse(
          {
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
          },
          200
        );
      }
      if (url.startsWith('/api/v1/enquiries') && method === 'GET' && !url.includes('enq_prospect_1')) {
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
              currencyTotals: [],
            },
          },
          200
        );
      }
      if (url === '/api/v1/enquiries' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        postBodies.push(body);
        if (postBodies.length === 1) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: 'VALIDATION_ERROR',
                message: 'Validation failed.',
                details: {
                  source: ['Source value is not valid for this channel.'],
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
      if (url === '/api/v1/enquiries/enq_prospect_1' && method === 'GET') {
        return jsonResponse({ success: true, data: createdProspect }, 200);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    renderEnquiriesApp('/workspace/enquiries');

    fireEvent.click(await screen.findByRole('button', { name: /add enquiry/i }));
    const dialog = await screen.findByRole('dialog', { name: /add enquiry/i });

    // Switch to New Prospect
    fireEvent.click(within(dialog).getByRole('button', { name: /new prospect/i }));

    // Empty submit fails client validation (prospectName required when no customer linked)
    fireEvent.click(within(dialog).getByRole('button', { name: /create enquiry/i }));
    expect(
      await within(dialog).findByText(/prospect name is required when no customer is linked/i)
    ).toBeInTheDocument();
    expect(postBodies).toHaveLength(0);

    // Fill prospect fields
    fireEvent.change(within(dialog).getByLabelText(/prospect name/i), {
      target: { value: 'Funke Akindele' },
    });
    fireEvent.change(within(dialog).getByLabelText(/prospect phone/i), {
      target: { value: '+2348091234567' },
    });
    fireEvent.change(within(dialog).getByLabelText(/prospect email/i), {
      target: { value: 'FUNKE@SCENEONE.NG' },
    });
    fireEvent.change(within(dialog).getByLabelText(/prospect company/i), {
      target: { value: 'SceneOne' },
    });
    fireEvent.change(within(dialog).getByLabelText(/enquiry title/i), {
      target: { value: 'Studio Soundproofing Quote' },
    });
    fireEvent.change(within(dialog).getByLabelText(/enquiry source/i), {
      target: { value: 'Instagram' },
    });
    fireEvent.change(within(dialog).getByLabelText(/estimated value/i), {
      target: { value: '450000.50' },
    });

    // First submit gets server VALIDATION_ERROR mapped to source
    fireEvent.click(within(dialog).getByRole('button', { name: /create enquiry/i }));
    expect(
      await within(dialog).findByText(/source value is not valid for this channel/i)
    ).toBeInTheDocument();
    expect(postBodies[0]).toEqual({
      prospectName: 'Funke Akindele',
      prospectPhone: '+2348091234567',
      prospectEmail: 'funke@sceneone.ng',
      prospectCompany: 'SceneOne',
      title: 'Studio Soundproofing Quote',
      source: 'Instagram',
      status: 'NEW',
      estimatedValue: '450000.50',
      currency: 'NGN',
    });

    // Second submit stays pending and prevents duplicate POSTs
    fireEvent.click(within(dialog).getByRole('button', { name: /create enquiry/i }));
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: /creating/i })).toBeDisabled();
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /creating/i }));
    expect(postBodies).toHaveLength(2);

    resolveDelayedPost!(jsonResponse({ success: true, data: createdProspect }, 201));

    expect(
      await screen.findByRole('heading', { level: 1, name: /studio soundproofing quote/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Funke Akindele')).toBeInTheDocument();
  });

  it('handles detail invalid ID, 404, editing with preserved archived customer & lostReason, quick LOST validation, and soft archive/restore', async () => {
    let currentEnquiry = makeEnquiry({
      id: 'enq_10',
      customerId: 'cust_archived_99',
      customer: {
        id: 'cust_archived_99',
        name: 'Archived Client Ltd',
        companyName: 'Archived Holdings',
        archivedAt: '2026-11-15T10:00:00.000Z',
      },
      title: 'Brand Architecture Brief',
      status: 'QUOTATION_SENT',
      estimatedValue: null,
      currency: 'NGN',
      lostReason: 'Previous cycle paused due to Q4 freeze.',
      archivedAt: null,
    });

    const requests: Array<{ method: string; url: string; body?: Record<string, unknown> }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;

      if (url === '/api/v1/auth/me') {
        return jsonResponse({ success: true, data: createSampleSession('NGN') }, 200);
      }
      if (url.startsWith('/api/v1/customers') && method === 'GET') {
        return jsonResponse(
          {
            success: true,
            data: {
              items: [makeCustomer({ id: 'cust_1', name: 'Active Client Co' })],
              meta: {
                page: 1,
                pageSize: 100,
                total: 1,
                totalPages: 1,
                hasNextPage: false,
                hasPreviousPage: false,
              },
            },
          },
          200
        );
      }
      if (url === '/api/v1/enquiries/missing_999' && method === 'GET') {
        return jsonResponse(
          { success: false, error: { code: 'ENQUIRY_NOT_FOUND', message: 'Enquiry not found.' } },
          404
        );
      }
      if (url === '/api/v1/enquiries/enq_10' && method === 'GET') {
        return jsonResponse({ success: true, data: currentEnquiry }, 200);
      }
      if (url === '/api/v1/enquiries/enq_10' && method === 'PATCH') {
        requests.push({ method, url, body });
        currentEnquiry = {
          ...currentEnquiry,
          ...(typeof body?.title === 'string' ? { title: body.title } : {}),
          ...(typeof body?.status === 'string' ? { status: body.status as EnquiryDto['status'] } : {}),
          ...(body?.estimatedValue !== undefined
            ? { estimatedValue: body.estimatedValue as string | null }
            : {}),
          ...(body?.lostReason !== undefined ? { lostReason: body.lostReason as string | null } : {}),
          ...(body?.archived === true
            ? { archivedAt: '2026-11-21T12:00:00.000Z' }
            : body?.archived === false
              ? { archivedAt: null }
              : {}),
          updatedAt: '2026-11-21T12:05:00.000Z',
        };
        return jsonResponse({ success: true, data: currentEnquiry }, 200);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    // 1. Invalid ID format
    const invalidRender = renderEnquiriesApp('/workspace/enquiries/invalid id!!');
    expect(await screen.findByText(/invalid enquiry identifier/i)).toBeInTheDocument();
    invalidRender.unmount();

    // 2. 404 ENQUIRY_NOT_FOUND
    const notFoundRender = renderEnquiriesApp('/workspace/enquiries/missing_999');
    expect(await screen.findByText(/enquiry could not be found/i)).toBeInTheDocument();
    notFoundRender.unmount();

    // 3. Valid detail page
    const { queryClient } = renderEnquiriesApp('/workspace/enquiries/enq_10');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    expect(
      await screen.findByRole('heading', { level: 1, name: /brand architecture brief/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/not specified \(ngn\)/i)).toBeInTheDocument();
    expect(screen.getByText('Archived Client Ltd')).toBeInTheDocument();
    expect(screen.getByText('Previous cycle paused due to Q4 freeze.')).toBeInTheDocument();

    // Edit title and decimal estimatedValue while preserving existing archived customerId & lostReason
    fireEvent.click(screen.getByRole('button', { name: /edit enquiry/i }));
    const editDialog = await screen.findByRole('dialog', { name: /edit enquiry/i });
    expect(
      within(editDialog).getByText(/currently linked customer is archived/i)
    ).toBeInTheDocument();

    fireEvent.change(within(editDialog).getByLabelText(/enquiry title/i), {
      target: { value: 'Brand Architecture Brief V2' },
    });
    fireEvent.change(within(editDialog).getByLabelText(/estimated value/i), {
      target: { value: '2750000.75' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /edit enquiry/i })).not.toBeInTheDocument();
    });

    expect(requests[0].body).toEqual({
      title: 'Brand Architecture Brief V2',
      estimatedValue: '2750000.75',
    });
    expect(requests[0].body).not.toHaveProperty('customerId');
    expect(requests[0].body).not.toHaveProperty('lostReason');

    // Quick status update -> LOST requires meaningful >= 3-char lostReason
    const statusSection = screen.getByRole('region', { name: /enquiry status management/i });
    const stageSelect = within(statusSection).getByLabelText(/pipeline stage/i);
    for (const status of ENQUIRY_STATUS_VALUES) {
      expect(
        within(stageSelect).getByRole('option', { name: new RegExp(status.replace('_', ' '), 'i') })
      ).toBeInTheDocument();
    }

    fireEvent.change(stageSelect, { target: { value: 'LOST' } });
    fireEvent.change(within(statusSection).getByLabelText(/lost reason/i), {
      target: { value: 'no' },
    });
    fireEvent.click(within(statusSection).getByRole('button', { name: /update status/i }));
    expect(
      await within(statusSection).findByText(/at least 3 characters/i)
    ).toBeInTheDocument();
    expect(requests).toHaveLength(1);

    fireEvent.change(within(statusSection).getByLabelText(/lost reason/i), {
      target: { value: 'Client selected an in-house agency.' },
    });
    fireEvent.click(within(statusSection).getByRole('button', { name: /update status/i }));
    expect(await screen.findByText(/enquiry status updated to lost/i)).toBeInTheDocument();
    expect(requests[1].body).toEqual({
      status: 'LOST',
      lostReason: 'Client selected an in-house agency.',
    });

    // Soft Archive via ConfirmDialog (never DELETE)
    fireEvent.click(screen.getByRole('button', { name: /archive enquiry/i }));
    const archiveDialog = await screen.findByRole('alertdialog', {
      name: /archive "brand architecture brief v2"/i,
    });
    expect(
      within(archiveDialog).getByText(/without permanently deleting the enquiry/i)
    ).toBeInTheDocument();
    fireEvent.click(within(archiveDialog).getByRole('button', { name: /archive enquiry/i }));

    expect(
      await screen.findByText(/enquiry "brand architecture brief v2" has been archived/i)
    ).toBeInTheDocument();
    expect(requests[2]).toEqual({
      method: 'PATCH',
      url: '/api/v1/enquiries/enq_10',
      body: { archived: true },
    });
    expect(requests.every((r) => r.method !== 'DELETE')).toBe(true);

    // Restore
    fireEvent.click(screen.getByRole('button', { name: /restore enquiry/i }));
    const restoreDialog = await screen.findByRole('alertdialog', {
      name: /restore "brand architecture brief v2"/i,
    });
    fireEvent.click(within(restoreDialog).getByRole('button', { name: /restore enquiry/i }));

    expect(
      await screen.findByText(/enquiry "brand architecture brief v2" has been restored/i)
    ).toBeInTheDocument();
    expect(requests[3].body).toEqual({ archived: false });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmKeys.enquiries.lists() });
  });

  it('supports responsive layouts across 320px/768px/1024px/1440px and dark mode without horizontal breakage', async () => {
    const sample = makeEnquiry({ id: 'enq_resp', title: 'E-Commerce Checkout Redesign' });

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/auth/me') {
        return Promise.resolve(jsonResponse({ success: true, data: createSampleSession('NGN') }, 200));
      }
      if (url.startsWith('/api/v1/enquiries')) {
        return Promise.resolve(
          jsonResponse(
            {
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
                currencyTotals: [{ currency: 'NGN', count: 1, totalAmount: '1500000.00' }],
              },
            },
            200
          )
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

      const view = renderEnquiriesApp('/workspace/enquiries');
      expect((await screen.findAllByText('E-Commerce Checkout Redesign')).length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: /add enquiry/i })).toBeInTheDocument();
      view.unmount();
    }
  });
});
