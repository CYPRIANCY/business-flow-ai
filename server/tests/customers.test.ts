import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { createActivityRouter } from '../src/modules/activity/activity.routes.js';
import { ActivityService } from '../src/modules/activity/activity.service.js';
import { createAuthRouter } from '../src/modules/auth/auth.routes.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { createCustomersRouter } from '../src/modules/customers/customers.routes.js';
import { CustomersService } from '../src/modules/customers/customers.service.js';
import { EmailService } from '../src/modules/email/email.service.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from '../src/modules/email/email.types.js';
import { createMockAuthDatabase } from './helpers/mockAuthDb.js';

const TEST_SECRET = 'customers-module-test-secret-32-chars-minimum';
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

function buildCustomersHarness() {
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
  const { requireAuth, requireWorkspace } = createAuthMiddleware(
    prismaMock,
    () => TEST_SECRET
  );

  const authRouter = createAuthRouter({
    authService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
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

  const app = createApp({
    authRouter,
    activityRouter,
    customerRouter,
    cookieSecret: TEST_SECRET,
  });

  return { app, state, prismaMock, provider, customersService };
}

async function registerVerifyAndLogin(
  harness: ReturnType<typeof buildCustomersHarness>,
  input: { name: string; email: string; businessName: string }
) {
  await request(harness.app).post('/api/v1/auth/register').send({
    name: input.name,
    email: input.email,
    password: 'Password123',
    businessName: input.businessName,
  });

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
    workspace: loginRes.body.data.workspace as { id: string; name: string },
  };
}

describe('Stage 2: Customers Module', () => {
  let harness: ReturnType<typeof buildCustomersHarness>;

  beforeEach(() => {
    harness = buildCustomersHarness();
  });

  it('requires authentication and verified email across all Customer endpoints', async () => {
    expect((await request(harness.app).get('/api/v1/customers')).status).toBe(401);
    expect((await request(harness.app).get('/api/v1/customers/cust_1')).status).toBe(401);
    expect(
      (
        await request(harness.app)
          .post('/api/v1/customers')
          .set('Origin', ORIGIN)
          .send({ name: 'Test Customer', phone: '+2348000000000' })
      ).status
    ).toBe(401);
    expect(
      (
        await request(harness.app)
          .patch('/api/v1/customers/cust_1')
          .set('Origin', ORIGIN)
          .send({ name: 'Updated' })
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
      .get('/api/v1/customers')
      .set('Cookie', [signedCookie]);
    expect(unverifiedGet.status).toBe(403);
    expect(unverifiedGet.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('creates a customer, normalizes inputs, records CUSTOMER_CREATED activity with authenticated actorId, and retrieves by ID', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const createRes = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: '  Tunde Bakare  ',
        phone: '  +234 803 412 8890  ',
        email: '  TUNDE@VerveFoods.NG ',
        companyName: '  Verve Foods Nigeria  ',
        notes: '  Prefers WhatsApp updates.  ',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data).toMatchObject({
      businessId: account.workspace.id,
      name: 'Tunde Bakare',
      phone: '+234 803 412 8890',
      email: 'tunde@vervefoods.ng',
      companyName: 'Verve Foods Nigeria',
      notes: 'Prefers WhatsApp updates.',
      archivedAt: null,
    });

    const customerId = createRes.body.data.id as string;

    const getRes = await account.agent.get(`/api/v1/customers/${customerId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.id).toBe(customerId);

    const activityRes = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'CUSTOMER', entityId: customerId });
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.data.items).toHaveLength(1);
    expect(activityRes.body.data.items[0]).toMatchObject({
      businessId: account.workspace.id,
      actorId: account.user.id,
      entityType: 'CUSTOMER',
      entityId: customerId,
      action: 'CUSTOMER_CREATED',
      summary: 'Added customer Tunde Bakare (Verve Foods Nigeria)',
    });
  });

  it('supports pagination, search across fields, allowlisted sorting, and archived/unarchived lifecycle without DELETE', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const c1 = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: 'Zara Bello',
        phone: '+2348011111111',
        email: 'zara@zenith.ng',
        companyName: 'Zenith Retail',
      });
    const c2 = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: 'Amaka Obi',
        phone: '+2348022222222',
        email: 'amaka@novatech.ng',
        companyName: 'NovaTech Advisory',
      });
    const c3 = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: 'Chinedu Eze',
        phone: '+2348033333333',
        email: '',
        companyName: '',
      });

    expect(c3.body.data.email).toBeNull();
    expect(c3.body.data.companyName).toBeNull();

    // Deterministic timestamps for sorting tests
    harness.state.customers[0].createdAt = new Date('2026-11-18T10:00:00.000Z');
    harness.state.customers[1].createdAt = new Date('2026-11-19T10:00:00.000Z');
    harness.state.customers[2].createdAt = new Date('2026-11-20T10:00:00.000Z');

    // Pagination & sorting by name asc
    const page1 = await account.agent
      .get('/api/v1/customers')
      .query({ page: 1, pageSize: 2, sortBy: 'name', sortOrder: 'asc' });
    expect(page1.status).toBe(200);
    expect(page1.body.data.items.map((c: any) => c.name)).toEqual(['Amaka Obi', 'Chinedu Eze']);
    expect(page1.body.data.meta).toEqual({
      page: 1,
      pageSize: 2,
      total: 3,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    // Reject arbitrary non-allowlisted sort field
    const badSort = await account.agent
      .get('/api/v1/customers')
      .query({ sortBy: 'businessId' });
    expect(badSort.status).toBe(400);
    expect(badSort.body.error.code).toBe('VALIDATION_ERROR');

    // Search by companyName / phone / email case-insensitively
    const searchCompany = await account.agent
      .get('/api/v1/customers')
      .query({ search: 'novatech' });
    expect(searchCompany.status).toBe(200);
    expect(searchCompany.body.data.items).toHaveLength(1);
    expect(searchCompany.body.data.items[0].id).toBe(c2.body.data.id);

    const searchPhone = await account.agent
      .get('/api/v1/customers')
      .query({ search: '801111' });
    expect(searchPhone.status).toBe(200);
    expect(searchPhone.body.data.items).toHaveLength(1);
    expect(searchPhone.body.data.items[0].id).toBe(c1.body.data.id);

    // Update customer info
    const updateRes = await account.agent
      .patch(`/api/v1/customers/${c2.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({
        companyName: 'NovaTech Advisory Ltd',
        notes: 'VIP retainer',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.companyName).toBe('NovaTech Advisory Ltd');
    expect(updateRes.body.data.notes).toBe('VIP retainer');

    // Archive customer c1
    const archiveRes = await account.agent
      .patch(`/api/v1/customers/${c1.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.archivedAt).not.toBeNull();

    // Default list excludes archived customer c1
    const defaultList = await account.agent.get('/api/v1/customers');
    expect(defaultList.status).toBe(200);
    expect(defaultList.body.data.items.map((c: any) => c.id)).not.toContain(c1.body.data.id);
    expect(defaultList.body.data.meta.total).toBe(2);

    // Archived customer remains readable directly by ID
    const getArchived = await account.agent.get(`/api/v1/customers/${c1.body.data.id}`);
    expect(getArchived.status).toBe(200);
    expect(getArchived.body.data.archivedAt).not.toBeNull();

    // archived=true returns only archived customers
    const archivedOnly = await account.agent
      .get('/api/v1/customers')
      .query({ archived: 'true' });
    expect(archivedOnly.status).toBe(200);
    expect(archivedOnly.body.data.items).toHaveLength(1);
    expect(archivedOnly.body.data.items[0].id).toBe(c1.body.data.id);

    // includeArchived=true returns both active and archived
    const allCustomers = await account.agent
      .get('/api/v1/customers')
      .query({ includeArchived: 'true' });
    expect(allCustomers.status).toBe(200);
    expect(allCustomers.body.data.meta.total).toBe(3);

    // Unarchive c1
    const unarchiveRes = await account.agent
      .patch(`/api/v1/customers/${c1.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ archived: false });
    expect(unarchiveRes.status).toBe(200);
    expect(unarchiveRes.body.data.archivedAt).toBeNull();

    // Verify lifecycle activity events recorded
    const c1Activity = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'CUSTOMER', entityId: c1.body.data.id, sortOrder: 'asc' });
    expect(c1Activity.body.data.items.map((e: any) => e.action)).toEqual([
      'CUSTOMER_CREATED',
      'CUSTOMER_ARCHIVED',
      'CUSTOMER_UNARCHIVED',
    ]);

    // No DELETE endpoint exposed
    const deleteRes = await account.agent
      .delete(`/api/v1/customers/${c1.body.data.id}`)
      .set('Origin', ORIGIN);
    expect(deleteRes.status).toBe(404);
  });

  it('rejects invalid payloads, empty updates, forged businessId/actorId, and missing/cross-site Origin', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const created = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Valid Client', phone: '+2348099999999' });
    const customerId = created.body.data.id as string;

    // Empty PATCH body rejected
    const emptyPatch = await account.agent
      .patch(`/api/v1/customers/${customerId}`)
      .set('Origin', ORIGIN)
      .send({});
    expect(emptyPatch.status).toBe(400);
    expect(emptyPatch.body.error.code).toBe('VALIDATION_ERROR');

    // Invalid fields rejected
    const badPatch = await account.agent
      .patch(`/api/v1/customers/${customerId}`)
      .set('Origin', ORIGIN)
      .send({ email: 'not-an-email' });
    expect(badPatch.status).toBe(400);

    const badParam = await account.agent.get('/api/v1/customers/invalid!id');
    expect(badParam.status).toBe(400);

    // Forged businessId and actorId rejected strictly
    const forgedCreate = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: 'Forged Tenant',
        phone: '+2348012345678',
        businessId: 'biz_other',
        actorId: 'usr_other',
      });
    expect(forgedCreate.status).toBe(400);
    expect(forgedCreate.body.error.code).toBe('VALIDATION_ERROR');

    const forgedPatch = await account.agent
      .patch(`/api/v1/customers/${customerId}`)
      .set('Origin', ORIGIN)
      .send({ name: 'Updated', businessId: 'biz_other' });
    expect(forgedPatch.status).toBe(400);

    const forgedQuery = await account.agent
      .get('/api/v1/customers')
      .query({ businessId: 'biz_other' });
    expect(forgedQuery.status).toBe(400);

    // Conflicting archived + includeArchived rejected
    const conflictingArchiveFilter = await account.agent
      .get('/api/v1/customers')
      .query({ archived: 'true', includeArchived: 'true' });
    expect(conflictingArchiveFilter.status).toBe(400);

    // Same-origin CSRF checks on cookie-authenticated POST and PATCH
    const missingOriginPost = await account.agent
      .post('/api/v1/customers')
      .send({ name: 'No Origin', phone: '+2348011112222' });
    expect(missingOriginPost.status).toBe(403);
    expect(missingOriginPost.body.error.code).toBe('INVALID_ORIGIN');

    const evilOriginPatch = await account.agent
      .patch(`/api/v1/customers/${customerId}`)
      .set('Origin', 'https://evil.example')
      .send({ name: 'CSRF Attack' });
    expect(evilOriginPatch.status).toBe(403);
    expect(evilOriginPatch.body.error.code).toBe('INVALID_ORIGIN');
  });

  it('enforces strict cross-workspace read, update, and archive isolation', async () => {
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
      .send({
        name: 'Beta Secret Client',
        phone: '+2348055555555',
        email: 'secret@beta.ng',
      });
    const custBId = custB.body.data.id as string;

    // Account A cannot list Account B's customer (even with forged x-business-id header)
    const listA = await accountA.agent
      .get('/api/v1/customers')
      .set('x-business-id', accountB.workspace.id);
    expect(listA.status).toBe(200);
    expect(listA.body.data.items).toHaveLength(0);

    // Account A receives 404 when attempting GET, PATCH, or archive on Account B's customer
    const crossGet = await accountA.agent.get(`/api/v1/customers/${custBId}`);
    expect(crossGet.status).toBe(404);
    expect(crossGet.body.error.code).toBe('CUSTOMER_NOT_FOUND');

    const crossPatch = await accountA.agent
      .patch(`/api/v1/customers/${custBId}`)
      .set('Origin', ORIGIN)
      .send({ name: 'Hijacked Name' });
    expect(crossPatch.status).toBe(404);

    const crossArchive = await accountA.agent
      .patch(`/api/v1/customers/${custBId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    expect(crossArchive.status).toBe(404);

    // Account B's record remains untouched
    const checkB = await accountB.agent.get(`/api/v1/customers/${custBId}`);
    expect(checkB.status).toBe(200);
    expect(checkB.body.data.name).toBe('Beta Secret Client');
    expect(checkB.body.data.archivedAt).toBeNull();
  });

  it('rolls back customer create and update atomically when activity recording fails and maps Prisma errors safely', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const baselineActivities = harness.state.activities.length;

    // 1. Rollback on create when activity write fails
    harness.state.failNextActivityCreate = true;
    const failedCreate = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Rolled Back Create', phone: '+2348077777777' });
    expect(failedCreate.status).toBe(500);
    expect(harness.state.customers).toHaveLength(0);
    expect(harness.state.activities).toHaveLength(baselineActivities);

    // Create a valid customer
    const created = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Original Name', phone: '+2348088888888' });
    expect(created.status).toBe(201);
    const custId = created.body.data.id as string;
    const activitiesAfterCreate = harness.state.activities.length;

    // 2. Rollback on update/archive when activity write fails
    harness.state.failNextActivityCreate = true;
    const failedUpdate = await account.agent
      .patch(`/api/v1/customers/${custId}`)
      .set('Origin', ORIGIN)
      .send({ name: 'Should Roll Back', archived: true });
    expect(failedUpdate.status).toBe(500);
    expect(harness.state.activities).toHaveLength(activitiesAfterCreate);

    const afterRollback = await account.agent.get(`/api/v1/customers/${custId}`);
    expect(afterRollback.body.data.name).toBe('Original Name');
    expect(afterRollback.body.data.archivedAt).toBeNull();

    // 3. Prisma error handling: P2002 -> 409 CONFLICT, P2025 -> 404 NOT_FOUND, unexpected P2010 -> 500
    harness.state.nextCustomerError = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: '6.6.0' }
    );
    const conflictRes = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Duplicate Client', phone: '+2348011112222' });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.error.code).toBe('CONFLICT');

    harness.state.nextCustomerError = new Prisma.PrismaClientKnownRequestError(
      'Record to update not found',
      { code: 'P2025', clientVersion: '6.6.0' }
    );
    const p2025Res = await account.agent
      .patch(`/api/v1/customers/${custId}`)
      .set('Origin', ORIGIN)
      .send({ name: 'Missing Target' });
    expect(p2025Res.status).toBe(404);
    expect(p2025Res.body.error.code).toBe('NOT_FOUND');

    harness.state.nextCustomerError = new Prisma.PrismaClientKnownRequestError(
      'Raw query failed: unexpected internal SQL issue',
      { code: 'P2010', clientVersion: '6.6.0', meta: { code: '42P01', message: 'relation missing' } }
    );
    const p2010Res = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Unexpected DB Err', phone: '+2348011113333' });
    expect(p2010Res.status).toBe(500);
    expect(p2010Res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });
});
