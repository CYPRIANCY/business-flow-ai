import { CurrencyCode, Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { SUPPORTED_CURRENCIES } from '../src/config/constants.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import {
  createApiRateLimiter,
  createAuthRateLimiter,
  createVerifyEmailRateLimiter,
} from '../src/middleware/rateLimiter.js';
import { createActivityRouter } from '../src/modules/activity/activity.routes.js';
import { ActivityService } from '../src/modules/activity/activity.service.js';
import { createAuthRouter } from '../src/modules/auth/auth.routes.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { createCustomersRouter } from '../src/modules/customers/customers.routes.js';
import { CustomersService } from '../src/modules/customers/customers.service.js';
import { EmailService } from '../src/modules/email/email.service.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from '../src/modules/email/email.types.js';
import { createEnquiriesRouter } from '../src/modules/enquiries/enquiries.routes.js';
import { EnquiriesService } from '../src/modules/enquiries/enquiries.service.js';
import { createFollowUpsRouter } from '../src/modules/follow-ups/followUps.routes.js';
import { FollowUpsService } from '../src/modules/follow-ups/followUps.service.js';
import { createTasksRouter } from '../src/modules/tasks/tasks.routes.js';
import { TasksService } from '../src/modules/tasks/tasks.service.js';
import { createMockAuthDatabase } from './helpers/mockAuthDb.js';

const TEST_SECRET = 'enquiries-module-test-secret-32-chars-minimum';
const ORIGIN = 'http://localhost:3000';

class CapturingEmailProvider implements EmailProvider {
  public readonly name = 'capturing';
  public messages: EmailMessage[] = [];
  public isConfigured() {
    return true;
  }
  public async send(message: EmailMessage): Promise<EmailSendResult> {
    this.messages.push(message);
    return { delivered: true, messageId: `msg_${this.messages.length}` };
  }
}

function buildEnquiriesHarness() {
  process.env.SESSION_SECRET = TEST_SECRET;
  process.env.COOKIE_SECURE = 'false';
  process.env.APP_URL = ORIGIN;

  const { state, prismaMock } = createMockAuthDatabase();
  const provider = new CapturingEmailProvider();
  const authService = new AuthService(
    prismaMock,
    new EmailService(provider),
    () => TEST_SECRET,
    () => ORIGIN
  );
  const activityService = new ActivityService(prismaMock);
  const customersService = new CustomersService(prismaMock);
  const enquiriesService = new EnquiriesService(prismaMock);
  const tasksService = new TasksService(prismaMock);
  const followUpsService = new FollowUpsService(prismaMock);
  const { requireAuth, requireWorkspace } = createAuthMiddleware(
    prismaMock,
    () => TEST_SECRET
  );

  const authRouter = createAuthRouter({
    authService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
    loginLimiter: createAuthRateLimiter(100),
    verifyEmailLimiter: createVerifyEmailRateLimiter(100),
  });
  const activityRouter = createActivityRouter({
    activityService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
  });
  const customerRouter = createCustomersRouter({
    customersService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
  });
  const enquiryRouter = createEnquiriesRouter({
    enquiriesService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
  });
  const taskRouter = createTasksRouter({
    tasksService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
  });
  const followUpRouter = createFollowUpsRouter({
    followUpsService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
  });

  const app = createApp({
    authRouter,
    activityRouter,
    customerRouter,
    enquiryRouter,
    taskRouter,
    followUpRouter,
    apiLimiter: createApiRateLimiter(500),
    cookieSecret: TEST_SECRET,
  });

  return {
    app,
    state,
    prismaMock,
    provider,
    customersService,
    enquiriesService,
    tasksService,
    followUpsService,
  };
}

async function registerVerifyAndLogin(
  harness: ReturnType<typeof buildEnquiriesHarness>,
  input: { name: string; email: string; businessName: string; defaultCurrency?: CurrencyCode }
) {
  await request(harness.app).post('/api/v1/auth/register').send({
    name: input.name,
    email: input.email,
    password: 'Password123',
    businessName: input.businessName,
  });

  if (input.defaultCurrency) {
    const createdBiz = harness.state.businesses.find((b) => b.name === input.businessName);
    if (createdBiz) {
      createdBiz.defaultCurrency = input.defaultCurrency;
    }
  }

  const verificationEmail = harness.provider.messages.find((m) => m.to === input.email)!;
  const token = decodeURIComponent(verificationEmail.text.match(/token=([^\s]+)/)![1]);
  await request(harness.app).get('/api/v1/auth/verify-email').query({ token });

  const agent = request.agent(harness.app);
  const loginRes = await agent.post('/api/v1/auth/login').send({
    email: input.email,
    password: 'Password123',
  });

  return {
    agent,
    user: loginRes.body.data.user as { id: string; name: string; email: string },
    workspace: loginRes.body.data.workspace as {
      id: string;
      name: string;
      defaultCurrency: CurrencyCode;
    },
  };
}

describe('Stage 3: Enquiries Module', () => {
  let harness: ReturnType<typeof buildEnquiriesHarness>;

  beforeEach(() => {
    harness = buildEnquiriesHarness();
  });

  it('requires authentication and verified email across all Enquiry endpoints', async () => {
    expect((await request(harness.app).get('/api/v1/enquiries')).status).toBe(401);
    expect((await request(harness.app).get('/api/v1/enquiries/enq_1')).status).toBe(401);
    expect(
      (
        await request(harness.app)
          .post('/api/v1/enquiries')
          .set('Origin', ORIGIN)
          .send({ prospectName: 'Jane Doe', title: 'Audit', source: 'Referral' })
      ).status
    ).toBe(401);
    expect(
      (
        await request(harness.app)
          .patch('/api/v1/enquiries/enq_1')
          .set('Origin', ORIGIN)
          .send({ title: 'Updated' })
      ).status
    ).toBe(401);

    // Unverified account with active session cookie is blocked with 403 EMAIL_NOT_VERIFIED
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Unverified Owner',
      email: 'unverified@agency.ng',
      password: 'Password123',
      businessName: 'Pending Agency',
    });
    const { hashSessionToken, generateSessionToken, getSessionExpirationDate } = await import(
      '../src/utils/sessionToken.js'
    );
    const rawToken = generateSessionToken();
    harness.state.sessions.push({
      id: 'ses_unverified',
      userId: harness.state.users[0].id,
      businessId: harness.state.businesses[0].id,
      tokenHash: hashSessionToken(rawToken, TEST_SECRET),
      expiresAt: getSessionExpirationDate(),
      revokedAt: null,
      lastSeenAt: null,
      userAgent: null,
      ipAddress: null,
      createdAt: new Date(),
    });
    const { createHmac } = await import('node:crypto');
    const sig = createHmac('sha256', TEST_SECRET)
      .update(rawToken)
      .digest('base64')
      .replace(/=+$/, '');
    const signedCookie = `bf_session=s%3A${encodeURIComponent(`${rawToken}.${sig}`)}`;

    const unverifiedGet = await request(harness.app)
      .get('/api/v1/enquiries')
      .set('Cookie', [signedCookie]);
    expect(unverifiedGet.status).toBe(403);
    expect(unverifiedGet.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('creates customer-linked and prospect enquiries, enforces customer-or-prospect invariant, and records ENQUIRY_CREATED', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const customerRes = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: 'Tunde Bakare',
        phone: '+2348034128890',
        companyName: 'Verve Foods Nigeria',
      });
    const customerId = customerRes.body.data.id as string;

    // 1. Customer-linked enquiry inherits workspace default NGN currency
    const linkedCreate = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        customerId,
        title: '  Q4 Retail Campaign Retainer  ',
        description: '  Full social + outdoor rollout  ',
        source: '  Referral ',
        estimatedValue: '250000.5',
      });

    expect(linkedCreate.status).toBe(201);
    expect(linkedCreate.body.data).toMatchObject({
      businessId: account.workspace.id,
      customerId,
      customer: {
        id: customerId,
        name: 'Tunde Bakare',
        companyName: 'Verve Foods Nigeria',
        archivedAt: null,
      },
      title: 'Q4 Retail Campaign Retainer',
      description: 'Full social + outdoor rollout',
      source: 'Referral',
      status: 'NEW',
      estimatedValue: '250000.50',
      currency: 'NGN',
      nextFollowUpAt: null,
      lostReason: null,
      archivedAt: null,
    });

    // 2. Prospect enquiry (customerId: null, prospectName supplied)
    const prospectCreate = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: '  Kemi Adeyemi ',
        prospectPhone: ' +2348091112222 ',
        prospectEmail: ' KEMI@HorizonLabs.NG ',
        prospectCompany: ' Horizon Labs ',
        title: 'Brand Identity Refresh',
        source: 'Instagram',
        estimatedValue: 1200,
        currency: 'USD',
      });

    expect(prospectCreate.status).toBe(201);
    expect(prospectCreate.body.data).toMatchObject({
      customerId: null,
      customer: null,
      prospectName: 'Kemi Adeyemi',
      prospectPhone: '+2348091112222',
      prospectEmail: 'kemi@horizonlabs.ng',
      prospectCompany: 'Horizon Labs',
      currency: 'USD',
      estimatedValue: '1200.00',
    });

    const linkedId = linkedCreate.body.data.id as string;
    const prospectId = prospectCreate.body.data.id as string;

    // 3. Reject create with neither customerId nor prospectName
    const missingIdentity = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        title: 'Orphan Enquiry',
        source: 'Website',
      });
    expect(missingIdentity.status).toBe(400);
    expect(missingIdentity.body.error.code).toBe('VALIDATION_ERROR');

    // 4. Reject partial PATCH that breaks customer-or-prospect invariant
    const clearCustomerOnLinked = await account.agent
      .patch(`/api/v1/enquiries/${linkedId}`)
      .set('Origin', ORIGIN)
      .send({ customerId: null });
    expect(clearCustomerOnLinked.status).toBe(400);
    expect(clearCustomerOnLinked.body.error.code).toBe('VALIDATION_ERROR');

    const clearProspectOnProspect = await account.agent
      .patch(`/api/v1/enquiries/${prospectId}`)
      .set('Origin', ORIGIN)
      .send({ prospectName: '   ' });
    expect(clearProspectOnProspect.status).toBe(400);
    expect(clearProspectOnProspect.body.error.code).toBe('VALIDATION_ERROR');

    // 5. Retrieve single enquiry and check recorded ActivityEvent
    const getRes = await account.agent.get(`/api/v1/enquiries/${linkedId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.id).toBe(linkedId);

    const activityRes = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'ENQUIRY', entityId: linkedId });
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.data.items).toHaveLength(1);
    expect(activityRes.body.data.items[0]).toMatchObject({
      businessId: account.workspace.id,
      actorId: account.user.id,
      entityType: 'ENQUIRY',
      entityId: linkedId,
      action: 'ENQUIRY_CREATED',
      summary: 'Logged enquiry Q4 Retail Campaign Retainer (NGN 250000.50)',
    });
  });

  it('rejects linking to archived customers while keeping existing linked enquiries readable and updatable', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const activeCustomer = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Active Client', phone: '+2348011111111' });
    const archivedCustomer = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Old Archived Client', phone: '+2348022222222' });

    const activeCustId = activeCustomer.body.data.id as string;
    const archivedCustId = archivedCustomer.body.data.id as string;

    await account.agent
      .patch(`/api/v1/customers/${archivedCustId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });

    // Reject create linked to archived customer
    const createArchivedLink = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        customerId: archivedCustId,
        title: 'Should Fail Link',
        source: 'Email',
      });
    expect(createArchivedLink.status).toBe(400);
    expect(createArchivedLink.body.error.code).toBe('ARCHIVED_CUSTOMER_LINK');

    // Create enquiry on active customer first
    const validEnquiry = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        customerId: activeCustId,
        title: 'Website Revamp',
        source: 'Referral',
      });
    const enquiryId = validEnquiry.body.data.id as string;

    // Reject reassigning an existing enquiry to an archived customer
    const reassignArchived = await account.agent
      .patch(`/api/v1/enquiries/${enquiryId}`)
      .set('Origin', ORIGIN)
      .send({ customerId: archivedCustId });
    expect(reassignArchived.status).toBe(400);
    expect(reassignArchived.body.error.code).toBe('ARCHIVED_CUSTOMER_LINK');

    // Archive activeCustId AFTER the enquiry was linked
    await account.agent
      .patch(`/api/v1/customers/${activeCustId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });

    // Existing enquiry remains readable via GET /:id and GET /
    const getAfterCustomerArchive = await account.agent.get(`/api/v1/enquiries/${enquiryId}`);
    expect(getAfterCustomerArchive.status).toBe(200);
    expect(getAfterCustomerArchive.body.data.customer.archivedAt).not.toBeNull();

    const listAfterCustomerArchive = await account.agent.get('/api/v1/enquiries');
    expect(listAfterCustomerArchive.status).toBe(200);
    expect(listAfterCustomerArchive.body.data.items.map((e: any) => e.id)).toContain(enquiryId);

    // Unrelated updates succeed without failing archived-customer link check
    const updateUnrelated = await account.agent
      .patch(`/api/v1/enquiries/${enquiryId}`)
      .set('Origin', ORIGIN)
      .send({
        title: 'Website Revamp Phase 2',
        status: 'CONTACTED',
        customerId: activeCustId, // unchanged redundant customerId
      });
    expect(updateUnrelated.status).toBe(200);
    expect(updateUnrelated.body.data.title).toBe('Website Revamp Phase 2');
    expect(updateUnrelated.body.data.status).toBe('CONTACTED');
  });

  it('validates all EnquiryStatus values, enforces lostReason on LOST, and preserves lostReason across unrelated edits', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    // Reject creating as LOST without meaningful lostReason
    const createLostNoReason = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Seyi Balogun',
        title: 'ERP Integration',
        source: 'Cold Call',
        status: 'LOST',
        lostReason: 'no', // < 3 chars
      });
    expect(createLostNoReason.status).toBe(400);
    expect(createLostNoReason.body.error.code).toBe('VALIDATION_ERROR');

    // Reject invalid status
    const createBadStatus = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Seyi Balogun',
        title: 'ERP Integration',
        source: 'Cold Call',
        status: 'CANCELLED',
      });
    expect(createBadStatus.status).toBe(400);

    // Create normal enquiry and step through allowed statuses
    const created = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Seyi Balogun',
        title: 'ERP Integration',
        source: 'Cold Call',
        status: 'NEW',
      });
    const enquiryId = created.body.data.id as string;

    for (const status of ['CONTACTED', 'QUOTATION_SENT', 'ON_HOLD', 'WON']) {
      const stepRes = await account.agent
        .patch(`/api/v1/enquiries/${enquiryId}`)
        .set('Origin', ORIGIN)
        .send({ status });
      expect(stepRes.status).toBe(200);
      expect(stepRes.body.data.status).toBe(status);
    }

    // Reject transitioning to LOST without meaningful lostReason
    const toLostWithoutReason = await account.agent
      .patch(`/api/v1/enquiries/${enquiryId}`)
      .set('Origin', ORIGIN)
      .send({ status: 'LOST', lostReason: '   ' });
    expect(toLostWithoutReason.status).toBe(400);

    // Transition to LOST with meaningful lostReason
    const toLost = await account.agent
      .patch(`/api/v1/enquiries/${enquiryId}`)
      .set('Origin', ORIGIN)
      .send({ status: 'LOST', lostReason: 'Client postponed until next fiscal quarter.' });
    expect(toLost.status).toBe(200);
    expect(toLost.body.data.status).toBe('LOST');
    expect(toLost.body.data.lostReason).toBe('Client postponed until next fiscal quarter.');

    // Reject clearing lostReason while status remains LOST
    const clearLostReasonWhileLost = await account.agent
      .patch(`/api/v1/enquiries/${enquiryId}`)
      .set('Origin', ORIGIN)
      .send({ lostReason: null });
    expect(clearLostReasonWhileLost.status).toBe(400);

    // Unrelated update (and status change away from LOST) preserves lostReason unless explicitly changed
    const moveToOnHold = await account.agent
      .patch(`/api/v1/enquiries/${enquiryId}`)
      .set('Origin', ORIGIN)
      .send({ status: 'ON_HOLD', description: 'Re-evaluating budget.' });
    expect(moveToOnHold.status).toBe(200);
    expect(moveToOnHold.body.data.status).toBe('ON_HOLD');
    expect(moveToOnHold.body.data.lostReason).toBe(
      'Client postponed until next fiscal quarter.'
    );
  });

  it('validates monetary values & currencies, inherits/retains workspace default currency, and groups currencyTotals separately', async () => {
    const gbpAccount = await registerVerifyAndLogin(harness, {
      name: 'Chidi Obi',
      email: 'chidi@londonbridge.uk',
      businessName: 'London Bridge Consult',
      defaultCurrency: 'GBP',
    });

    // Inherits workspace defaultCurrency ('GBP') when omitted
    const inheritedGbp = await gbpAccount.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Oliver Grant',
        title: 'UK Advisory Retainer',
        source: 'Website',
        estimatedValue: '1500.75',
      });
    expect(inheritedGbp.status).toBe(201);
    expect(inheritedGbp.body.data.currency).toBe('GBP');
    expect(inheritedGbp.body.data.estimatedValue).toBe('1500.75');

    // Change workspace defaultCurrency later in DB -> existing enquiry keeps GBP, new enquiry gets EUR
    const biz = harness.state.businesses.find((b) => b.id === gbpAccount.workspace.id)!;
    biz.defaultCurrency = 'EUR';

    const existingAfterDefaultChange = await gbpAccount.agent.get(
      `/api/v1/enquiries/${inheritedGbp.body.data.id}`
    );
    expect(existingAfterDefaultChange.body.data.currency).toBe('GBP');

    const newDefaultEur = await gbpAccount.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Marie Claire',
        title: 'EU Expansion Audit',
        source: 'Referral',
        estimatedValue: '2500.00',
      });
    expect(newDefaultEur.status).toBe(201);
    expect(newDefaultEur.body.data.currency).toBe('EUR');

    // Verify all 8 supported currencies accepted cleanly
    for (const currency of SUPPORTED_CURRENCIES) {
      const res = await gbpAccount.agent
        .post('/api/v1/enquiries')
        .set('Origin', ORIGIN)
        .send({
          prospectName: `Client ${currency}`,
          title: `Deal ${currency}`,
          source: 'Direct',
          estimatedValue: '10.05',
          currency,
        });
      expect(res.status).toBe(201);
      expect(res.body.data.currency).toBe(currency);
      expect(res.body.data.estimatedValue).toBe('10.05');
    }

    // Reject negative value, > 2 decimal places, overflow (> Decimal(14,2)), and unsupported currency
    for (const badPayload of [
      { prospectName: 'Bad1', title: 'Neg', source: 'Direct', estimatedValue: -50 },
      { prospectName: 'Bad2', title: 'Prec', source: 'Direct', estimatedValue: '12.345' },
      {
        prospectName: 'Bad3',
        title: 'Max',
        source: 'Direct',
        estimatedValue: '1000000000000.00',
      },
      {
        prospectName: 'Bad4',
        title: 'Cur',
        source: 'Direct',
        estimatedValue: '100',
        currency: 'BTC',
      },
    ]) {
      const badRes = await gbpAccount.agent
        .post('/api/v1/enquiries')
        .set('Origin', ORIGIN)
        .send(badPayload);
      expect(badRes.status).toBe(400);
    }

    // Paginated list still returns complete per-currency totals across matching rows without mixing currencies
    const listRes = await gbpAccount.agent
      .get('/api/v1/enquiries')
      .query({ page: 1, pageSize: 2 });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(2);

    const gbpSummary = listRes.body.data.currencyTotals.find((c: any) => c.currency === 'GBP');
    const eurSummary = listRes.body.data.currencyTotals.find((c: any) => c.currency === 'EUR');
    expect(gbpSummary).toEqual({ currency: 'GBP', totalAmount: '1510.80', count: 2 });
    expect(eurSummary).toEqual({ currency: 'EUR', totalAmount: '2510.05', count: 2 });
  });

  it('supports filtering, customer/company search, allowlisted sorting, date ranges, and archive lifecycle without DELETE', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const c1 = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: 'Bola Tinubu-Williams',
        phone: '+2348011111111',
        companyName: 'Meridian Logistics',
      });
    const custId = c1.body.data.id as string;

    const e1 = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        customerId: custId,
        title: 'Fleet Branding Quote',
        source: 'WhatsApp',
        status: 'QUOTATION_SENT',
        estimatedValue: '400000.00',
        currency: 'NGN',
        receivedAt: '2026-11-05T10:00:00.000Z',
      });
    const e2 = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Yusuf Musa',
        prospectCompany: 'Northern Grain Co',
        title: 'Packaging Redesign',
        source: 'Referral',
        status: 'NEW',
        estimatedValue: '150000.00',
        currency: 'NGN',
        receivedAt: '2026-11-10T10:00:00.000Z',
      });
    const e3 = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Grace Etim',
        title: 'Social Media Retainer',
        source: 'Instagram',
        status: 'WON',
        estimatedValue: '2000.00',
        currency: 'USD',
        receivedAt: '2026-11-15T10:00:00.000Z',
      });

    expect(e1.status).toBe(201);
    expect(e2.status).toBe(201);
    expect(e3.status).toBe(201);

    // Search matches linked customer companyName
    const searchCustomerCompany = await account.agent
      .get('/api/v1/enquiries')
      .query({ search: 'meridian' });
    expect(searchCustomerCompany.status).toBe(200);
    expect(searchCustomerCompany.body.data.items.map((i: any) => i.id)).toEqual([
      e1.body.data.id,
    ]);

    // Filter by case-insensitive source + status + customerId + currency
    const filtered = await account.agent
      .get('/api/v1/enquiries')
      .query({ source: 'whatsapp', status: 'QUOTATION_SENT', customerId: custId, currency: 'NGN' });
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.items).toHaveLength(1);
    expect(filtered.body.data.items[0].id).toBe(e1.body.data.id);

    // Date range filter
    const dateRange = await account.agent.get('/api/v1/enquiries').query({
      from: '2026-11-08T00:00:00.000Z',
      to: '2026-11-12T23:59:59.000Z',
    });
    expect(dateRange.status).toBe(200);
    expect(dateRange.body.data.items.map((i: any) => i.id)).toEqual([e2.body.data.id]);

    // Reject inverted date range
    const badRange = await account.agent.get('/api/v1/enquiries').query({
      from: '2026-11-15T00:00:00.000Z',
      to: '2026-11-01T00:00:00.000Z',
    });
    expect(badRange.status).toBe(400);

    // Sort by estimatedValue asc & reject non-allowlisted sortBy
    const sortedValue = await account.agent
      .get('/api/v1/enquiries')
      .query({ sortBy: 'estimatedValue', sortOrder: 'asc' });
    expect(sortedValue.status).toBe(200);
    expect(sortedValue.body.data.items.map((i: any) => i.id)).toEqual([
      e3.body.data.id,
      e2.body.data.id,
      e1.body.data.id,
    ]);

    const badSort = await account.agent
      .get('/api/v1/enquiries')
      .query({ sortBy: 'businessId' });
    expect(badSort.status).toBe(400);

    // Archive e2 -> excluded from default list, present in archived=true and includeArchived=true
    const archiveRes = await account.agent
      .patch(`/api/v1/enquiries/${e2.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.archivedAt).not.toBeNull();

    const activeList = await account.agent.get('/api/v1/enquiries');
    expect(activeList.body.data.items.map((i: any) => i.id)).not.toContain(e2.body.data.id);
    expect(activeList.body.data.meta.total).toBe(2);

    const archivedOnly = await account.agent
      .get('/api/v1/enquiries')
      .query({ archived: 'true' });
    expect(archivedOnly.body.data.items.map((i: any) => i.id)).toEqual([e2.body.data.id]);

    const includeArchived = await account.agent
      .get('/api/v1/enquiries')
      .query({ includeArchived: 'true' });
    expect(includeArchived.body.data.meta.total).toBe(3);

    // Unarchive e2
    const unarchiveRes = await account.agent
      .patch(`/api/v1/enquiries/${e2.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ archived: false });
    expect(unarchiveRes.status).toBe(200);
    expect(unarchiveRes.body.data.archivedAt).toBeNull();

    // Activity history records lifecycle actions
    const activityRes = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'ENQUIRY', entityId: e2.body.data.id, sortOrder: 'asc' });
    expect(activityRes.body.data.items.map((a: any) => a.action)).toEqual([
      'ENQUIRY_CREATED',
      'ENQUIRY_ARCHIVED',
      'ENQUIRY_UNARCHIVED',
    ]);

    // No DELETE endpoint exposed
    const deleteRes = await account.agent
      .delete(`/api/v1/enquiries/${e2.body.data.id}`)
      .set('Origin', ORIGIN);
    expect(deleteRes.status).toBe(404);
  });

  it('enforces cross-workspace isolation, strict validation, CSRF origin checks, transaction rollback, and Prisma error mapping', async () => {
    const accountA = await registerVerifyAndLogin(harness, {
      name: 'Owner A',
      email: 'owner-a@agency.ng',
      businessName: 'Agency Alpha',
    });
    const accountB = await registerVerifyAndLogin(harness, {
      name: 'Owner B',
      email: 'owner-b@agency.ng',
      businessName: 'Agency Beta',
    });

    const custB = await accountB.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Beta Client', phone: '+2348055555555' });
    const custBId = custB.body.data.id as string;

    const enqB = await accountB.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ customerId: custBId, title: 'Secret Beta Enquiry', source: 'Referral' });
    const enqBId = enqB.body.data.id as string;

    // Cross-workspace customer link returns 404 CUSTOMER_NOT_FOUND
    const crossCustLink = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ customerId: custBId, title: 'Cross Link', source: 'Email' });
    expect(crossCustLink.status).toBe(404);
    expect(crossCustLink.body.error.code).toBe('CUSTOMER_NOT_FOUND');

    // Cross-workspace GET, PATCH, and list isolation (even with forged x-business-id)
    const listA = await accountA.agent
      .get('/api/v1/enquiries')
      .set('x-business-id', accountB.workspace.id);
    expect(listA.status).toBe(200);
    expect(listA.body.data.items).toHaveLength(0);

    const crossGet = await accountA.agent.get(`/api/v1/enquiries/${enqBId}`);
    expect(crossGet.status).toBe(404);
    expect(crossGet.body.error.code).toBe('ENQUIRY_NOT_FOUND');

    const crossPatch = await accountA.agent
      .patch(`/api/v1/enquiries/${enqBId}`)
      .set('Origin', ORIGIN)
      .send({ title: 'Hijacked', archived: true });
    expect(crossPatch.status).toBe(404);

    // Forged businessId, actorId, nextFollowUpAt rejected strictly + empty PATCH rejected
    const forgedCreate = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Sam',
        title: 'Forged Fields',
        source: 'Direct',
        businessId: accountB.workspace.id,
        nextFollowUpAt: '2026-12-01T10:00:00.000Z',
      });
    expect(forgedCreate.status).toBe(400);
    expect(forgedCreate.body.error.code).toBe('VALIDATION_ERROR');

    // Missing / cross-site Origin rejected (403 INVALID_ORIGIN)
    const missingOrigin = await accountB.agent
      .post('/api/v1/enquiries')
      .send({ prospectName: 'No Origin', title: 'CSRF', source: 'Direct' });
    expect(missingOrigin.status).toBe(403);
    expect(missingOrigin.body.error.code).toBe('INVALID_ORIGIN');

    const evilOrigin = await accountB.agent
      .patch(`/api/v1/enquiries/${enqBId}`)
      .set('Origin', 'https://evil.example')
      .send({ title: 'CSRF Update' });
    expect(evilOrigin.status).toBe(403);
    expect(evilOrigin.body.error.code).toBe('INVALID_ORIGIN');

    const emptyPatch = await accountB.agent
      .patch(`/api/v1/enquiries/${enqBId}`)
      .set('Origin', ORIGIN)
      .send({});
    expect(emptyPatch.status).toBe(400);

    // Atomic transaction rollback when activity recording fails on create & update
    const baselineActivities = harness.state.activities.length;
    const baselineEnquiries = harness.state.enquiries.length;
    harness.state.failNextActivityCreate = true;
    const rollbackCreate = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ prospectName: 'Rollback', title: 'Should Rollback', source: 'Email' });
    expect(rollbackCreate.status).toBe(500);
    expect(harness.state.enquiries).toHaveLength(baselineEnquiries);
    expect(harness.state.activities).toHaveLength(baselineActivities);

    harness.state.failNextActivityCreate = true;
    const rollbackUpdate = await accountB.agent
      .patch(`/api/v1/enquiries/${enqBId}`)
      .set('Origin', ORIGIN)
      .send({ title: 'Should Also Rollback', archived: true });
    expect(rollbackUpdate.status).toBe(500);

    const checkB = await accountB.agent.get(`/api/v1/enquiries/${enqBId}`);
    expect(checkB.body.data.title).toBe('Secret Beta Enquiry');
    expect(checkB.body.data.archivedAt).toBeNull();

    // Prisma error mapping: P2010 constraint -> 400 VALIDATION_ERROR, unexpected P2010 -> 500
    harness.state.nextEnquiryError = new Prisma.PrismaClientKnownRequestError(
      'Raw query failed: constraint enquiries_estimated_value_non_negative',
      {
        code: 'P2010',
        clientVersion: '6.6.0',
        meta: { code: '23514', message: 'enquiries_estimated_value_non_negative' },
      }
    );
    const checkConstraintErr = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ prospectName: 'Check', title: 'Check Err', source: 'Email' });
    expect(checkConstraintErr.status).toBe(400);
    expect(checkConstraintErr.body.error.code).toBe('CONSTRAINT_VIOLATION');

    harness.state.nextEnquiryError = new Prisma.PrismaClientKnownRequestError(
      'Foreign key constraint failed',
      { code: 'P2003', clientVersion: '6.6.0' }
    );
    const fkErr = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ prospectName: 'FK', title: 'FK Err', source: 'Email' });
    expect(fkErr.status).toBe(400);
    expect(fkErr.body.error.code).toBe('INVALID_REFERENCE');

    harness.state.nextEnquiryError = new Prisma.PrismaClientKnownRequestError(
      'Unexpected DB failure',
      {
        code: 'P2010',
        clientVersion: '6.6.0',
        meta: { code: '42P01', message: 'relation missing' },
      }
    );
    const unexpectedDbErr = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ prospectName: 'DB', title: 'DB Err', source: 'Email' });
    expect(unexpectedDbErr.status).toBe(500);
    expect(unexpectedDbErr.body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });
});

describe('Stage 3A.2: Prospect-to-Customer Conversion', () => {
  let harness: ReturnType<typeof buildEnquiriesHarness>;

  beforeEach(() => {
    harness = buildEnquiriesHarness();
  });

  it('requires authentication, verified email, and valid Origin on convert-to-customer', async () => {
    const unauth = await request(harness.app)
      .post('/api/v1/enquiries/enq_1/convert-to-customer')
      .set('Origin', ORIGIN)
      .send({});
    expect(unauth.status).toBe(401);

    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const missingOrigin = await account.agent
      .post('/api/v1/enquiries/enq_1/convert-to-customer')
      .send({});
    expect(missingOrigin.status).toBe(403);
    expect(missingOrigin.body.error.code).toBe('INVALID_ORIGIN');

    const evilOrigin = await account.agent
      .post('/api/v1/enquiries/enq_1/convert-to-customer')
      .set('Origin', 'https://evil.example')
      .send({});
    expect(evilOrigin.status).toBe(403);
    expect(evilOrigin.body.error.code).toBe('INVALID_ORIGIN');
  });

  it('converts a prospect enquiry using existing prospect details (empty & omitted body), preserves non-prospect fields, clears prospect fields, and records both ActivityEvents', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const receivedAt = '2026-11-01T09:30:00.000Z';
    const createdEnquiry = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Kemi Adeyemi',
        prospectPhone: '+2348091112222',
        prospectEmail: 'KEMI@HorizonLabs.NG',
        prospectCompany: 'Horizon Labs',
        title: 'Q4 Launch Campaign',
        description: 'Social + outdoor deliverables',
        source: 'Instagram',
        status: 'QUOTATION_SENT',
        estimatedValue: '350000.00',
        currency: 'NGN',
        receivedAt,
      });
    expect(createdEnquiry.status).toBe(201);
    const enquiryId = createdEnquiry.body.data.id as string;

    // Schedule a follow-up so nextFollowUpAt is populated and verify it is preserved
    const directFollowUpRes = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({
        enquiryId,
        dueAt: '2026-12-01T10:00:00.000Z',
        notes: 'Check signed proposal',
      });
    expect(directFollowUpRes.status).toBe(201);

    // Send POST with NO body at all (omitted body)
    const convertRes = await account.agent
      .post(`/api/v1/enquiries/${enquiryId}/convert-to-customer`)
      .set('Origin', ORIGIN);

    expect(convertRes.status).toBe(201);
    expect(convertRes.body.success).toBe(true);
    const { customer, enquiry, linkedRecordsUpdated } = convertRes.body.data;

    expect(customer).toMatchObject({
      businessId: account.workspace.id,
      name: 'Kemi Adeyemi',
      phone: '+2348091112222',
      email: 'kemi@horizonlabs.ng',
      companyName: 'Horizon Labs',
      notes: null,
      archivedAt: null,
    });
    expect(typeof customer.id).toBe('string');

    expect(enquiry).toMatchObject({
      id: enquiryId,
      businessId: account.workspace.id,
      customerId: customer.id,
      customer: {
        id: customer.id,
        name: 'Kemi Adeyemi',
        companyName: 'Horizon Labs',
        archivedAt: null,
      },
      prospectName: null,
      prospectPhone: null,
      prospectEmail: null,
      prospectCompany: null,
      title: 'Q4 Launch Campaign',
      description: 'Social + outdoor deliverables',
      source: 'Instagram',
      status: 'QUOTATION_SENT', // NOT auto-changed to WON
      estimatedValue: '350000.00',
      currency: 'NGN',
      receivedAt,
      nextFollowUpAt: '2026-12-01T10:00:00.000Z',
      lostReason: null,
      archivedAt: null,
    });

    expect(linkedRecordsUpdated).toEqual({
      tasks: 0,
      followUps: 1,
    });

    // Verify both ActivityEvents and their metadata
    const customerActivities = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'CUSTOMER', entityId: customer.id });
    expect(customerActivities.status).toBe(200);
    expect(customerActivities.body.data.items).toHaveLength(1);
    expect(customerActivities.body.data.items[0]).toMatchObject({
      entityType: 'CUSTOMER',
      entityId: customer.id,
      action: 'CUSTOMER_CREATED',
      metadata: {
        customerName: 'Kemi Adeyemi',
        companyName: 'Horizon Labs',
        convertedFromEnquiryId: enquiryId,
      },
    });

    const enquiryActivities = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'ENQUIRY', entityId: enquiryId, sortOrder: 'asc' });
    expect(enquiryActivities.status).toBe(200);
    const conversionEvent = enquiryActivities.body.data.items.find(
      (ev: any) => ev.action === 'ENQUIRY_CONVERTED_TO_CUSTOMER'
    );
    expect(conversionEvent).toBeDefined();
    expect(conversionEvent).toMatchObject({
      entityType: 'ENQUIRY',
      entityId: enquiryId,
      action: 'ENQUIRY_CONVERTED_TO_CUSTOMER',
      summary: 'Converted prospect enquiry Q4 Launch Campaign to customer Kemi Adeyemi',
      metadata: {
        customerId: customer.id,
        customerName: 'Kemi Adeyemi',
        linkedTasksUpdated: 0,
        linkedFollowUpsUpdated: 1,
        previousProspect: {
          name: 'Kemi Adeyemi',
          phone: '+2348091112222',
          email: 'kemi@horizonlabs.ng',
          company: 'Horizon Labs',
        },
      },
    });
  });

  it('converts a prospect enquiry with explicit overrides and empty-body fallback cleanly', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    // Enquiry missing prospectPhone initially
    const enq1 = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Tunde Prospect',
        prospectEmail: 'old@prospect.ng',
        prospectCompany: 'Old Co',
        title: 'Website Refresh',
        source: 'Referral',
      });
    const enq1Id = enq1.body.data.id as string;

    const convertOverrides = await account.agent
      .post(`/api/v1/enquiries/${enq1Id}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({
        name: '  Tunde Adeyinka  ',
        phone: ' +2348030009999 ',
        email: '  TUNDE@NewCo.NG ',
        companyName: '  New Co Ltd  ',
        notes: '  Prefers WhatsApp updates before 11am  ',
      });
    expect(convertOverrides.status).toBe(201);
    expect(convertOverrides.body.data.customer).toMatchObject({
      name: 'Tunde Adeyinka',
      phone: '+2348030009999',
      email: 'tunde@newco.ng',
      companyName: 'New Co Ltd',
      notes: 'Prefers WhatsApp updates before 11am',
    });

    const convEvent = harness.state.activities.find(
      (a) => a.entityId === enq1Id && a.action === 'ENQUIRY_CONVERTED_TO_CUSTOMER'
    );
    expect(convEvent?.metadata).toMatchObject({
      previousProspect: {
        name: 'Tunde Prospect',
        phone: null,
        email: 'old@prospect.ng',
        company: 'Old Co',
      },
    });

    // Empty {} body also works when enquiry already has prospectName and prospectPhone
    const enq2 = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Ngozi Eze',
        prospectPhone: '+2348025551234',
        title: 'Retainer',
        source: 'Direct',
      });
    const convertEmpty = await account.agent
      .post(`/api/v1/enquiries/${enq2.body.data.id}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(convertEmpty.status).toBe(201);
    expect(convertEmpty.body.data.customer.name).toBe('Ngozi Eze');
    expect(convertEmpty.body.data.customer.phone).toBe('+2348025551234');
  });

  it('rejects missing prospectPhone, invalid overrides, strict extra fields, archived enquiries, already-linked enquiries (409), and nonexistent/cross-workspace enquiries (404)', async () => {
    const accountA = await registerVerifyAndLogin(harness, {
      name: 'Owner A',
      email: 'owner-a@agency.ng',
      businessName: 'Agency Alpha',
    });
    const accountB = await registerVerifyAndLogin(harness, {
      name: 'Owner B',
      email: 'owner-b@agency.ng',
      businessName: 'Agency Beta',
    });

    // 1. Missing prospectPhone without phone override -> 400 VALIDATION_ERROR with fieldErrors.phone
    const noPhoneEnq = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'No Phone Prospect',
        title: 'SEO Audit',
        source: 'Email',
      });
    const noPhoneId = noPhoneEnq.body.data.id as string;

    const failNoPhone = await accountA.agent
      .post(`/api/v1/enquiries/${noPhoneId}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(failNoPhone.status).toBe(400);
    expect(failNoPhone.body.error.code).toBe('VALIDATION_ERROR');
    expect(failNoPhone.body.error.details.phone).toBeDefined();
    expect(harness.state.customers).toHaveLength(0);

    // 2. Invalid overrides (short name, short/empty phone, invalid email, forged businessId)
    for (const badBody of [
      { name: 'A', phone: '+2348012345678' },
      { phone: '12' },
      { phone: '   ' },
      { phone: '+2348012345678', email: 'not-an-email' },
      { phone: '+2348012345678', businessId: accountB.workspace.id },
      { phone: '+2348012345678', customerId: 'cust_forged' },
    ]) {
      const badRes = await accountA.agent
        .post(`/api/v1/enquiries/${noPhoneId}/convert-to-customer`)
        .set('Origin', ORIGIN)
        .send(badBody);
      expect(badRes.status).toBe(400);
      expect(badRes.body.error.code).toBe('VALIDATION_ERROR');
    }

    // 3. Archived enquiry -> 400 ARCHIVED_ENQUIRY_CONVERSION
    const archivedEnq = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Archived Lead',
        prospectPhone: '+2348010001111',
        title: 'Old Campaign',
        source: 'Referral',
      });
    const archivedId = archivedEnq.body.data.id as string;
    await accountA.agent
      .patch(`/api/v1/enquiries/${archivedId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });

    const failArchived = await accountA.agent
      .post(`/api/v1/enquiries/${archivedId}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(failArchived.status).toBe(400);
    expect(failArchived.body.error.code).toBe('ARCHIVED_ENQUIRY_CONVERSION');

    // 4. Already customer-linked enquiry -> 409 ENQUIRY_ALREADY_LINKED (both pre-linked and repeated conversion)
    const validEnq = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Repeat Lead',
        prospectPhone: '+2348012223333',
        title: 'Design Retainer',
        source: 'Website',
      });
    const validId = validEnq.body.data.id as string;

    const firstConvert = await accountA.agent
      .post(`/api/v1/enquiries/${validId}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(firstConvert.status).toBe(201);

    const repeatConvert = await accountA.agent
      .post(`/api/v1/enquiries/${validId}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(repeatConvert.status).toBe(409);
    expect(repeatConvert.body.error.code).toBe('ENQUIRY_ALREADY_LINKED');

    // Pre-existing customer-linked enquiry (never a prospect) also returns 409
    const existingCustId = firstConvert.body.data.customer.id as string;
    const preLinkedEnq = await accountA.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        customerId: existingCustId,
        title: 'Pre-linked Deal',
        source: 'Referral',
      });
    expect(preLinkedEnq.status).toBe(201);
    const convertPreLinked = await accountA.agent
      .post(`/api/v1/enquiries/${preLinkedEnq.body.data.id}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(convertPreLinked.status).toBe(409);
    expect(convertPreLinked.body.error.code).toBe('ENQUIRY_ALREADY_LINKED');

    // 5. Nonexistent enquiry -> 404 ENQUIRY_NOT_FOUND
    const missingEnq = await accountA.agent
      .post('/api/v1/enquiries/enq_does_not_exist/convert-to-customer')
      .set('Origin', ORIGIN)
      .send({});
    expect(missingEnq.status).toBe(404);
    expect(missingEnq.body.error.code).toBe('ENQUIRY_NOT_FOUND');

    // 6. Cross-workspace enquiry -> 404 ENQUIRY_NOT_FOUND (even with forged x-business-id)
    const crossConvert = await accountB.agent
      .post(`/api/v1/enquiries/${noPhoneId}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .set('x-business-id', accountA.workspace.id)
      .send({ phone: '+2348099998888' });
    expect(crossConvert.status).toBe(404);
    expect(crossConvert.body.error.code).toBe('ENQUIRY_NOT_FOUND');
  });

  it('propagates customerId onto linked tasks and both direct and task-only follow-ups without touching unrelated records', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const otherCustomer = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Existing Client', phone: '+2348011112222' });
    const otherCustomerId = otherCustomer.body.data.id as string;

    const targetEnq = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Damilola Savage',
        prospectPhone: '+2348039990000',
        title: 'Product Launch',
        source: 'Referral',
      });
    const targetEnqId = targetEnq.body.data.id as string;

    const unrelatedEnq = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Other Prospect',
        prospectPhone: '+2348041112222',
        title: 'Other Deal',
        source: 'Instagram',
      });
    const unrelatedEnqId = unrelatedEnq.body.data.id as string;

    // Tasks linked to target enquiry (customerId = null)
    const task1 = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: targetEnqId, title: 'Draft media plan' });
    const task2 = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: targetEnqId, title: 'Confirm ad budget' });
    const task1Id = task1.body.data.id as string;
    const task2Id = task2.body.data.id as string;

    // Unrelated task on another enquiry & task already linked to otherCustomer
    const unrelatedTask = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: unrelatedEnqId, title: 'Unrelated task' });
    const alreadyCustTask = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ customerId: otherCustomerId, title: 'Existing customer task' });

    // Follow-up 1: direct enquiryId follow-up (taskId = null, customerId = null)
    const directFu = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({
        enquiryId: targetEnqId,
        dueAt: '2026-12-02T10:00:00.000Z',
        notes: 'Direct enquiry follow-up',
      });

    // Follow-up 2: task-only follow-up (enquiryId = null, taskId = task1Id, customerId = null)
    const taskOnlyFu = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({
        taskId: task1Id,
        dueAt: '2026-12-03T10:00:00.000Z',
        notes: 'Task-only follow-up',
      });

    // Follow-up 3: unrelated follow-up on other enquiry
    const unrelatedFu = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({
        enquiryId: unrelatedEnqId,
        dueAt: '2026-12-04T10:00:00.000Z',
        notes: 'Unrelated follow-up',
      });

    // Follow-up 4: follow-up already linked to otherCustomer
    const alreadyCustFu = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({
        customerId: otherCustomerId,
        dueAt: '2026-12-05T10:00:00.000Z',
        notes: 'Other customer follow-up',
      });

    const convertRes = await account.agent
      .post(`/api/v1/enquiries/${targetEnqId}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(convertRes.status).toBe(201);
    const newCustomerId = convertRes.body.data.customer.id as string;
    expect(convertRes.body.data.linkedRecordsUpdated).toEqual({
      tasks: 2,
      followUps: 2,
    });

    // Verify Tasks
    expect((await account.agent.get(`/api/v1/tasks/${task1Id}`)).body.data.customerId).toBe(
      newCustomerId
    );
    expect((await account.agent.get(`/api/v1/tasks/${task2Id}`)).body.data.customerId).toBe(
      newCustomerId
    );
    expect(
      (await account.agent.get(`/api/v1/tasks/${unrelatedTask.body.data.id}`)).body.data.customerId
    ).toBeNull();
    expect(
      (await account.agent.get(`/api/v1/tasks/${alreadyCustTask.body.data.id}`)).body.data.customerId
    ).toBe(otherCustomerId);

    // Verify FollowUps
    expect(
      (await account.agent.get(`/api/v1/follow-ups/${directFu.body.data.id}`)).body.data.customerId
    ).toBe(newCustomerId);
    expect(
      (await account.agent.get(`/api/v1/follow-ups/${taskOnlyFu.body.data.id}`)).body.data.customerId
    ).toBe(newCustomerId);
    expect(
      (await account.agent.get(`/api/v1/follow-ups/${unrelatedFu.body.data.id}`)).body.data.customerId
    ).toBeNull();
    expect(
      (await account.agent.get(`/api/v1/follow-ups/${alreadyCustFu.body.data.id}`)).body.data.customerId
    ).toBe(otherCustomerId);
  });

  it('rolls back customer creation, enquiry update, task/follow-up propagation, and activity events atomically on failure', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const enqRes = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Rollback Prospect',
        prospectPhone: '+2348051234567',
        prospectEmail: 'rollback@agency.ng',
        prospectCompany: 'Rollback Co',
        title: 'Rollback Deal',
        source: 'Email',
      });
    const enquiryId = enqRes.body.data.id as string;

    const taskRes = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId, title: 'Rollback Task' });
    const taskId = taskRes.body.data.id as string;

    const fuRes = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ taskId, dueAt: '2026-12-05T10:00:00.000Z' });
    const fuId = fuRes.body.data.id as string;

    const baselineCustomers = harness.state.customers.length;
    const baselineActivities = harness.state.activities.length;

    // 1. Fail on activity creation after customer + enquiry + task + follow-up updates
    harness.state.failNextActivityCreate = true;
    const failActivity = await account.agent
      .post(`/api/v1/enquiries/${enquiryId}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(failActivity.status).toBe(500);
    expect(harness.state.customers).toHaveLength(baselineCustomers);
    expect(harness.state.activities).toHaveLength(baselineActivities);

    const enqAfterFail1 = (await account.agent.get(`/api/v1/enquiries/${enquiryId}`)).body.data;
    expect(enqAfterFail1.customerId).toBeNull();
    expect(enqAfterFail1.prospectName).toBe('Rollback Prospect');
    expect(enqAfterFail1.prospectPhone).toBe('+2348051234567');
    expect((await account.agent.get(`/api/v1/tasks/${taskId}`)).body.data.customerId).toBeNull();
    expect((await account.agent.get(`/api/v1/follow-ups/${fuId}`)).body.data.customerId).toBeNull();

    // 2. Fail on followUp.updateMany after customer + enquiry + task updates
    harness.state.nextFollowUpError = new Error('Simulated follow-up propagation failure');
    const failFollowUp = await account.agent
      .post(`/api/v1/enquiries/${enquiryId}/convert-to-customer`)
      .set('Origin', ORIGIN)
      .send({});
    expect(failFollowUp.status).toBe(500);
    expect(harness.state.customers).toHaveLength(baselineCustomers);
    expect(harness.state.activities).toHaveLength(baselineActivities);

    const enqAfterFail2 = (await account.agent.get(`/api/v1/enquiries/${enquiryId}`)).body.data;
    expect(enqAfterFail2.customerId).toBeNull();
    expect((await account.agent.get(`/api/v1/tasks/${taskId}`)).body.data.customerId).toBeNull();
  });

  it('prevents duplicate customer creation on concurrent conversion attempts (one 201, one 409)', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const enqRes = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Concurrent Lead',
        prospectPhone: '+2348076543210',
        title: 'Concurrent Deal',
        source: 'WhatsApp',
      });
    const enquiryId = enqRes.body.data.id as string;

    const [res1, res2] = await Promise.all([
      account.agent
        .post(`/api/v1/enquiries/${enquiryId}/convert-to-customer`)
        .set('Origin', ORIGIN)
        .send({}),
      account.agent
        .post(`/api/v1/enquiries/${enquiryId}/convert-to-customer`)
        .set('Origin', ORIGIN)
        .send({}),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const conflictRes = res1.status === 409 ? res1 : res2;
    expect(conflictRes.body.error.code).toBe('ENQUIRY_ALREADY_LINKED');

    expect(harness.state.customers).toHaveLength(1);
    const updatedEnq = (await account.agent.get(`/api/v1/enquiries/${enquiryId}`)).body.data;
    expect(updatedEnq.customerId).toBe(harness.state.customers[0].id);
  });
});
