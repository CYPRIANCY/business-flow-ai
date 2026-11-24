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
import { createEnquiriesRouter } from '../src/modules/enquiries/enquiries.routes.js';
import { EnquiriesService } from '../src/modules/enquiries/enquiries.service.js';
import { createTasksRouter } from '../src/modules/tasks/tasks.routes.js';
import { TasksService } from '../src/modules/tasks/tasks.service.js';
import { createMockAuthDatabase } from './helpers/mockAuthDb.js';

const TEST_SECRET = 'tasks-module-test-secret-32-chars-minimum';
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

function buildTasksHarness() {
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

  const app = createApp({
    authRouter,
    activityRouter,
    customerRouter,
    enquiryRouter,
    taskRouter,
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
  };
}

async function registerVerifyAndLogin(
  harness: ReturnType<typeof buildTasksHarness>,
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

describe('Stage 4: Tasks Module', () => {
  let harness: ReturnType<typeof buildTasksHarness>;

  beforeEach(() => {
    harness = buildTasksHarness();
  });

  it('requires authentication and verified email across all Task endpoints', async () => {
    expect((await request(harness.app).get('/api/v1/tasks')).status).toBe(401);
    expect((await request(harness.app).get('/api/v1/tasks/tsk_1')).status).toBe(401);
    expect(
      (
        await request(harness.app)
          .post('/api/v1/tasks')
          .set('Origin', ORIGIN)
          .send({ title: 'Prepare quote' })
      ).status
    ).toBe(401);
    expect(
      (
        await request(harness.app)
          .patch('/api/v1/tasks/tsk_1')
          .set('Origin', ORIGIN)
          .send({ title: 'Updated' })
      ).status
    ).toBe(401);

    // Unverified session returns 403 EMAIL_NOT_VERIFIED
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
      .get('/api/v1/tasks')
      .set('Cookie', [signedCookie]);
    expect(unverifiedGet.status).toBe(403);
    expect(unverifiedGet.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('creates tasks with optional parents, inherits customerId from enquiry, supports prospect enquiries, and rejects LINK_MISMATCH', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const cust1Res = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Tunde Bakare', phone: '+2348034128890', companyName: 'Verve Foods' });
    const cust2Res = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Kemi Balogun', phone: '+2348090001111', companyName: 'Kemi Studios' });
    const cust1Id = cust1Res.body.data.id as string;
    const cust2Id = cust2Res.body.data.id as string;

    const linkedEnqRes = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        customerId: cust1Id,
        title: 'Retail Packaging Rollout',
        source: 'Referral',
      });
    const prospectEnqRes = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        prospectName: 'Seyi Adeyemi',
        title: 'Launch Microsite',
        source: 'Instagram',
      });
    const linkedEnqId = linkedEnqRes.body.data.id as string;
    const prospectEnqId = prospectEnqRes.body.data.id as string;

    // 1. Standalone task (no parent)
    const standalone = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        title: '  Update internal rate card  ',
        description: '  Refresh Q4 agency pricing. ',
        priority: 'LOW',
      });
    expect(standalone.status).toBe(201);
    expect(standalone.body.data).toMatchObject({
      businessId: account.workspace.id,
      customerId: null,
      enquiryId: null,
      assigneeId: null,
      customer: null,
      enquiry: null,
      assignee: null,
      title: 'Update internal rate card',
      description: 'Refresh Q4 agency pricing.',
      status: 'OPEN',
      priority: 'LOW',
      completedAt: null,
      archivedAt: null,
    });

    // 2. Customer-only task
    const customerOnly = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        customerId: cust1Id,
        title: 'Send annual retainer contract',
        priority: 'HIGH',
      });
    expect(customerOnly.status).toBe(201);
    expect(customerOnly.body.data.customerId).toBe(cust1Id);
    expect(customerOnly.body.data.enquiryId).toBeNull();
    expect(customerOnly.body.data.customer.name).toBe('Tunde Bakare');

    // 3. Linked to enquiry WITHOUT supplying customerId -> automatically inherits enquiry.customerId
    const inherited = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        enquiryId: linkedEnqId,
        title: 'Draft packaging mockups',
        priority: 'URGENT',
      });
    expect(inherited.status).toBe(201);
    expect(inherited.body.data.enquiryId).toBe(linkedEnqId);
    expect(inherited.body.data.customerId).toBe(cust1Id);
    expect(inherited.body.data.customer.id).toBe(cust1Id);
    expect(inherited.body.data.enquiry.id).toBe(linkedEnqId);

    // 4. Consistent explicit customerId + enquiryId succeeds
    const consistent = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        customerId: cust1Id,
        enquiryId: linkedEnqId,
        title: 'Confirm print vendor timeline',
      });
    expect(consistent.status).toBe(201);
    expect(consistent.body.data.customerId).toBe(cust1Id);
    expect(consistent.body.data.enquiryId).toBe(linkedEnqId);

    // 5. Prospect enquiry without customer keeps customerId: null
    const prospectTask = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        enquiryId: prospectEnqId,
        title: 'Discovery call prep',
      });
    expect(prospectTask.status).toBe(201);
    expect(prospectTask.body.data.enquiryId).toBe(prospectEnqId);
    expect(prospectTask.body.data.customerId).toBeNull();

    // 6. Inconsistent customerId + customer-linked enquiry -> 400 LINK_MISMATCH
    const mismatchCreate = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        customerId: cust2Id,
        enquiryId: linkedEnqId,
        title: 'Mismatched customer',
      });
    expect(mismatchCreate.status).toBe(400);
    expect(mismatchCreate.body.error.code).toBe('LINK_MISMATCH');

    // 7. Prospect enquiry + non-null customerId -> 400 LINK_MISMATCH
    const prospectWithCustomer = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        customerId: cust1Id,
        enquiryId: prospectEnqId,
        title: 'Cannot pair prospect enquiry with customer',
      });
    expect(prospectWithCustomer.status).toBe(400);
    expect(prospectWithCustomer.body.error.code).toBe('LINK_MISMATCH');

    // 8. PATCH partial update consistency rules:
    // 8a. Clearing customerId while leaving customer-linked enquiryId fails with 400 LINK_MISMATCH
    const clearCustWhileEnquiryLinked = await account.agent
      .patch(`/api/v1/tasks/${inherited.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ customerId: null });
    expect(clearCustWhileEnquiryLinked.status).toBe(400);
    expect(clearCustWhileEnquiryLinked.body.error.code).toBe('LINK_MISMATCH');

    // 8b. Reassigning customer-only task to prospectEnqId (without customerId) clears inherited customerId to null
    const relinkToProspect = await account.agent
      .patch(`/api/v1/tasks/${customerOnly.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ enquiryId: prospectEnqId });
    expect(relinkToProspect.status).toBe(200);
    expect(relinkToProspect.body.data.enquiryId).toBe(prospectEnqId);
    expect(relinkToProspect.body.data.customerId).toBeNull();

    // 8c. Reassigning prospect task to linkedEnqId inherits cust1Id automatically
    const relinkToCustomerEnquiry = await account.agent
      .patch(`/api/v1/tasks/${relinkToProspect.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ enquiryId: linkedEnqId });
    expect(relinkToCustomerEnquiry.status).toBe(200);
    expect(relinkToCustomerEnquiry.body.data.enquiryId).toBe(linkedEnqId);
    expect(relinkToCustomerEnquiry.body.data.customerId).toBe(cust1Id);

    // 8d. Clearing both enquiryId and customerId together succeeds
    const clearBoth = await account.agent
      .patch(`/api/v1/tasks/${relinkToCustomerEnquiry.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ enquiryId: null, customerId: null });
    expect(clearBoth.status).toBe(200);
    expect(clearBoth.body.data.enquiryId).toBeNull();
    expect(clearBoth.body.data.customerId).toBeNull();

    // Activity history check: authenticated actorId derived from session user
    const activityRes = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'TASK', entityId: standalone.body.data.id });
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.data.items).toHaveLength(1);
    expect(activityRes.body.data.items[0]).toMatchObject({
      businessId: account.workspace.id,
      actorId: account.user.id,
      entityType: 'TASK',
      entityId: standalone.body.data.id,
      action: 'TASK_CREATED',
    });
  });

  it('rejects links to archived customers or enquiries while keeping existing tasks readable and updatable', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const cust = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Active Client', phone: '+2348011111111' });
    const archivedCust = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Archived Client', phone: '+2348022222222' });

    const custId = cust.body.data.id as string;
    const archivedCustId = archivedCust.body.data.id as string;

    const enq = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ customerId: custId, title: 'Active Enquiry', source: 'Email' });
    const archivedEnq = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ prospectName: 'Archived Prospect', title: 'Old Enquiry', source: 'Direct' });

    const enqId = enq.body.data.id as string;
    const archivedEnqId = archivedEnq.body.data.id as string;

    await account.agent
      .patch(`/api/v1/customers/${archivedCustId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    await account.agent
      .patch(`/api/v1/enquiries/${archivedEnqId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });

    // Reject new task linked to archived customer or archived enquiry
    const createArchivedCustTask = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ customerId: archivedCustId, title: 'Blocked cust link' });
    expect(createArchivedCustTask.status).toBe(400);
    expect(createArchivedCustTask.body.error.code).toBe('ARCHIVED_CUSTOMER_LINK');

    const createArchivedEnqTask = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: archivedEnqId, title: 'Blocked enq link' });
    expect(createArchivedEnqTask.status).toBe(400);
    expect(createArchivedEnqTask.body.error.code).toBe('ARCHIVED_ENQUIRY_LINK');

    // Create task linked to active customer + enquiry, plus standalone task for reassignment tests
    const existingTask = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqId, title: 'Deliverables checklist' });
    const standaloneTask = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ title: 'Standalone Task' });

    const existingTaskId = existingTask.body.data.id as string;
    const standaloneTaskId = standaloneTask.body.data.id as string;

    // Reject PATCH reassignment to archived customer or enquiry
    const reassignArchivedCust = await account.agent
      .patch(`/api/v1/tasks/${standaloneTaskId}`)
      .set('Origin', ORIGIN)
      .send({ customerId: archivedCustId });
    expect(reassignArchivedCust.status).toBe(400);
    expect(reassignArchivedCust.body.error.code).toBe('ARCHIVED_CUSTOMER_LINK');

    const reassignArchivedEnq = await account.agent
      .patch(`/api/v1/tasks/${standaloneTaskId}`)
      .set('Origin', ORIGIN)
      .send({ enquiryId: archivedEnqId });
    expect(reassignArchivedEnq.status).toBe(400);
    expect(reassignArchivedEnq.body.error.code).toBe('ARCHIVED_ENQUIRY_LINK');

    // Now archive BOTH parents after existingTask was created
    await account.agent
      .patch(`/api/v1/enquiries/${enqId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    await account.agent
      .patch(`/api/v1/customers/${custId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });

    // Existing task remains readable in GET /:id and GET /
    const getExisting = await account.agent.get(`/api/v1/tasks/${existingTaskId}`);
    expect(getExisting.status).toBe(200);
    expect(getExisting.body.data.customer.archivedAt).not.toBeNull();
    expect(getExisting.body.data.enquiry.archivedAt).not.toBeNull();

    const listExisting = await account.agent.get('/api/v1/tasks');
    expect(listExisting.status).toBe(200);
    expect(listExisting.body.data.items.map((t: any) => t.id)).toContain(existingTaskId);

    // Unrelated updates succeed even with archived parents (and even when redundant unchanged parent IDs are passed)
    const updateExisting = await account.agent
      .patch(`/api/v1/tasks/${existingTaskId}`)
      .set('Origin', ORIGIN)
      .send({
        title: 'Deliverables checklist v2',
        status: 'IN_PROGRESS',
        customerId: custId,
        enquiryId: enqId,
      });
    expect(updateExisting.status).toBe(200);
    expect(updateExisting.body.data.title).toBe('Deliverables checklist v2');
    expect(updateExisting.body.data.status).toBe('IN_PROGRESS');
  });

  it('validates workspace assignee membership and manages TaskStatus + completedAt transitions cleanly', async () => {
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

    // Assign task to valid workspace member (Owner A)
    const createdAssigned = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        title: 'Review Q4 budget',
        assigneeId: accountA.user.id,
        status: 'OPEN',
        priority: 'HIGH',
      });
    expect(createdAssigned.status).toBe(201);
    expect(createdAssigned.body.data.assigneeId).toBe(accountA.user.id);
    expect(createdAssigned.body.data.assignee).toEqual({
      id: accountA.user.id,
      name: accountA.user.name,
      email: accountA.user.email,
    });
    expect(createdAssigned.body.data.completedAt).toBeNull();

    const taskId = createdAssigned.body.data.id as string;

    // Cross-workspace assignee (Owner B) rejected with 403 FORBIDDEN_ASSIGNEE
    const crossCreateAssignee = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        title: 'Unauthorized assignee',
        assigneeId: accountB.user.id,
      });
    expect(crossCreateAssignee.status).toBe(403);
    expect(crossCreateAssignee.body.error.code).toBe('FORBIDDEN_ASSIGNEE');

    const crossPatchAssignee = await accountA.agent
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Origin', ORIGIN)
      .send({ assigneeId: accountB.user.id });
    expect(crossPatchAssignee.status).toBe(403);
    expect(crossPatchAssignee.body.error.code).toBe('FORBIDDEN_ASSIGNEE');

    // Invalid status/priority rejected
    const badStatus = await accountA.agent
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Origin', ORIGIN)
      .send({ status: 'DONE' });
    expect(badStatus.status).toBe(400);

    const badPriority = await accountA.agent
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Origin', ORIGIN)
      .send({ priority: 'CRITICAL' });
    expect(badPriority.status).toBe(400);

    // Transition to COMPLETED sets completedAt
    const completedRes = await accountA.agent
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Origin', ORIGIN)
      .send({ status: 'COMPLETED' });
    expect(completedRes.status).toBe(200);
    expect(completedRes.body.data.status).toBe('COMPLETED');
    const firstCompletedAt = completedRes.body.data.completedAt as string;
    expect(firstCompletedAt).not.toBeNull();

    // Unrelated update while COMPLETED preserves exact completedAt timestamp
    const unrelatedWhileCompleted = await accountA.agent
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Origin', ORIGIN)
      .send({ description: 'Signed off by finance.', status: 'COMPLETED', assigneeId: null });
    expect(unrelatedWhileCompleted.status).toBe(200);
    expect(unrelatedWhileCompleted.body.data.completedAt).toBe(firstCompletedAt);
    expect(unrelatedWhileCompleted.body.data.assigneeId).toBeNull();
    expect(unrelatedWhileCompleted.body.data.assignee).toBeNull();

    // Transition out of COMPLETED clears completedAt to null
    const reopened = await accountA.agent
      .patch(`/api/v1/tasks/${taskId}`)
      .set('Origin', ORIGIN)
      .send({ status: 'IN_PROGRESS' });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.status).toBe('IN_PROGRESS');
    expect(reopened.body.data.completedAt).toBeNull();

    // Creating directly as COMPLETED also sets completedAt immediately
    const createdCompleted = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ title: 'Already completed onboarding call', status: 'COMPLETED' });
    expect(createdCompleted.status).toBe(201);
    expect(createdCompleted.body.data.status).toBe('COMPLETED');
    expect(createdCompleted.body.data.completedAt).not.toBeNull();
  });

  it('supports pagination, filtering, search, allowlisted sorting, archive/unarchive without touching parents, and no DELETE', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const cust = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: 'Bola Ade',
        phone: '+2348012345678',
        companyName: 'Zenith Logistics',
      });
    const custId = cust.body.data.id as string;

    const enq = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({
        customerId: custId,
        title: 'Fleet Branding Proposal',
        source: 'Referral',
      });
    const enqId = enq.body.data.id as string;

    const pastDue = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const futureDue1 = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const futureDue2 = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();

    const t1 = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        enquiryId: enqId,
        assigneeId: account.user.id,
        title: 'Overdue client follow-up',
        status: 'OPEN',
        priority: 'URGENT',
        dueAt: pastDue,
      });
    const t2 = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        title: 'Prepare design deck',
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        dueAt: futureDue1,
      });
    const t3 = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        title: 'Archive internal invoice',
        status: 'COMPLETED',
        priority: 'LOW',
        dueAt: futureDue2,
      });

    // Search matches linked customer companyName and enquiry title
    const searchCustomerCompany = await account.agent
      .get('/api/v1/tasks')
      .query({ search: 'zenith' });
    expect(searchCustomerCompany.status).toBe(200);
    expect(searchCustomerCompany.body.data.items.map((t: any) => t.id)).toEqual([t1.body.data.id]);

    const searchEnquiryTitle = await account.agent
      .get('/api/v1/tasks')
      .query({ search: 'fleet branding' });
    expect(searchEnquiryTitle.body.data.items.map((t: any) => t.id)).toEqual([t1.body.data.id]);

    // Filter by status, priority, customerId, enquiryId, assigneeId, overdue
    const overdueRes = await account.agent
      .get('/api/v1/tasks')
      .query({ overdue: 'true', assigneeId: account.user.id });
    expect(overdueRes.status).toBe(200);
    expect(overdueRes.body.data.items.map((t: any) => t.id)).toEqual([t1.body.data.id]);

    const filteredRes = await account.agent
      .get('/api/v1/tasks')
      .query({ status: 'IN_PROGRESS', priority: 'MEDIUM' });
    expect(filteredRes.body.data.items.map((t: any) => t.id)).toEqual([t2.body.data.id]);

    // Due-date range filter & inverted range rejection
    const dueRange = await account.agent.get('/api/v1/tasks').query({
      dueFrom: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      dueTo: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    });
    expect(dueRange.status).toBe(200);
    expect(dueRange.body.data.items.map((t: any) => t.id)).toEqual([t2.body.data.id]);

    const badDueRange = await account.agent.get('/api/v1/tasks').query({
      dueFrom: futureDue2,
      dueTo: pastDue,
    });
    expect(badDueRange.status).toBe(400);

    // Allowlisted sorting (dueAt asc, priority desc) & non-allowlisted sortBy rejection
    const sortedByDue = await account.agent
      .get('/api/v1/tasks')
      .query({ sortBy: 'dueAt', sortOrder: 'asc', page: 1, pageSize: 2 });
    expect(sortedByDue.status).toBe(200);
    expect(sortedByDue.body.data.items.map((t: any) => t.id)).toEqual([
      t1.body.data.id,
      t2.body.data.id,
    ]);
    expect(sortedByDue.body.data.meta).toMatchObject({
      page: 1,
      pageSize: 2,
      total: 3,
      totalPages: 2,
      hasNextPage: true,
    });

    const badSort = await account.agent
      .get('/api/v1/tasks')
      .query({ sortBy: 'businessId' });
    expect(badSort.status).toBe(400);

    // Archive t1 -> excluded from default list, retrievable by ID, parents stay untouched
    const archiveRes = await account.agent
      .patch(`/api/v1/tasks/${t1.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.archivedAt).not.toBeNull();

    const custStillActive = await account.agent.get(`/api/v1/customers/${custId}`);
    expect(custStillActive.body.data.archivedAt).toBeNull();
    const enqStillActive = await account.agent.get(`/api/v1/enquiries/${enqId}`);
    expect(enqStillActive.body.data.archivedAt).toBeNull();

    const defaultList = await account.agent.get('/api/v1/tasks');
    expect(defaultList.body.data.items.map((t: any) => t.id)).not.toContain(t1.body.data.id);
    expect(defaultList.body.data.meta.total).toBe(2);

    const archivedById = await account.agent.get(`/api/v1/tasks/${t1.body.data.id}`);
    expect(archivedById.status).toBe(200);
    expect(archivedById.body.data.archivedAt).not.toBeNull();

    const archivedOnly = await account.agent
      .get('/api/v1/tasks')
      .query({ archived: 'true' });
    expect(archivedOnly.body.data.items.map((t: any) => t.id)).toEqual([t1.body.data.id]);

    const includeArchived = await account.agent
      .get('/api/v1/tasks')
      .query({ includeArchived: 'true' });
    expect(includeArchived.body.data.meta.total).toBe(3);

    // Unarchive t1
    const unarchiveRes = await account.agent
      .patch(`/api/v1/tasks/${t1.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ archived: false });
    expect(unarchiveRes.status).toBe(200);
    expect(unarchiveRes.body.data.archivedAt).toBeNull();

    // No-op PATCH does NOT record a duplicate activity event
    const activityBeforeNoOp = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'TASK', entityId: t1.body.data.id, sortOrder: 'asc' });
    expect(activityBeforeNoOp.body.data.items.map((a: any) => a.action)).toEqual([
      'TASK_CREATED',
      'TASK_ARCHIVED',
      'TASK_UNARCHIVED',
    ]);

    const noOpPatch = await account.agent
      .patch(`/api/v1/tasks/${t1.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ title: 'Overdue client follow-up', archived: false });
    expect(noOpPatch.status).toBe(200);

    const activityAfterNoOp = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'TASK', entityId: t1.body.data.id, sortOrder: 'asc' });
    expect(activityAfterNoOp.body.data.items).toHaveLength(3);

    // No DELETE endpoint exposed
    const deleteRes = await account.agent
      .delete(`/api/v1/tasks/${t3.body.data.id}`)
      .set('Origin', ORIGIN);
    expect(deleteRes.status).toBe(404);
  });

  it('enforces cross-workspace isolation, strict validation, CSRF origin checks, atomic rollback, and Prisma error mapping', async () => {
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
    const enqB = await accountB.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ customerId: custB.body.data.id, title: 'Beta Enquiry', source: 'Referral' });
    const taskB = await accountB.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqB.body.data.id, title: 'Beta Secret Task' });
    const taskBId = taskB.body.data.id as string;

    // Cross-workspace parent links return 404
    const crossCustLink = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ customerId: custB.body.data.id, title: 'Cross Customer' });
    expect(crossCustLink.status).toBe(404);
    expect(crossCustLink.body.error.code).toBe('CUSTOMER_NOT_FOUND');

    const crossEnqLink = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqB.body.data.id, title: 'Cross Enquiry' });
    expect(crossEnqLink.status).toBe(404);
    expect(crossEnqLink.body.error.code).toBe('ENQUIRY_NOT_FOUND');

    // Cross-workspace list, GET, PATCH, archive return 404 (forged header ignored)
    const listA = await accountA.agent
      .get('/api/v1/tasks')
      .set('x-business-id', accountB.workspace.id);
    expect(listA.status).toBe(200);
    expect(listA.body.data.items).toHaveLength(0);

    const crossGet = await accountA.agent.get(`/api/v1/tasks/${taskBId}`);
    expect(crossGet.status).toBe(404);
    expect(crossGet.body.error.code).toBe('TASK_NOT_FOUND');

    const crossPatch = await accountA.agent
      .patch(`/api/v1/tasks/${taskBId}`)
      .set('Origin', ORIGIN)
      .send({ title: 'Hijacked', archived: true });
    expect(crossPatch.status).toBe(404);

    // Forged businessId, actorId, completedAt rejected strictly; empty PATCH rejected
    const forgedCreate = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({
        title: 'Forged Fields',
        businessId: accountB.workspace.id,
        actorId: accountB.user.id,
        completedAt: new Date().toISOString(),
      });
    expect(forgedCreate.status).toBe(400);
    expect(forgedCreate.body.error.code).toBe('VALIDATION_ERROR');

    const emptyPatch = await accountB.agent
      .patch(`/api/v1/tasks/${taskBId}`)
      .set('Origin', ORIGIN)
      .send({});
    expect(emptyPatch.status).toBe(400);

    // Same-origin CSRF enforcement on POST & PATCH
    const missingOrigin = await accountA.agent
      .post('/api/v1/tasks')
      .send({ title: 'No Origin' });
    expect(missingOrigin.status).toBe(403);
    expect(missingOrigin.body.error.code).toBe('INVALID_ORIGIN');

    const evilOrigin = await accountB.agent
      .patch(`/api/v1/tasks/${taskBId}`)
      .set('Origin', 'https://evil.example')
      .send({ title: 'CSRF Attack' });
    expect(evilOrigin.status).toBe(403);
    expect(evilOrigin.body.error.code).toBe('INVALID_ORIGIN');

    // Atomic transaction rollback when activity recording fails on create & update
    const baselineTasks = harness.state.tasks.length;
    const baselineActivities = harness.state.activities.length;
    harness.state.failNextActivityCreate = true;
    const failedCreate = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ title: 'Should Rollback' });
    expect(failedCreate.status).toBe(500);
    expect(harness.state.tasks).toHaveLength(baselineTasks);
    expect(harness.state.activities).toHaveLength(baselineActivities);

    harness.state.failNextActivityCreate = true;
    const failedUpdate = await accountB.agent
      .patch(`/api/v1/tasks/${taskBId}`)
      .set('Origin', ORIGIN)
      .send({ title: 'Should Also Rollback', archived: true });
    expect(failedUpdate.status).toBe(500);

    const checkB = await accountB.agent.get(`/api/v1/tasks/${taskBId}`);
    expect(checkB.body.data.title).toBe('Beta Secret Task');
    expect(checkB.body.data.archivedAt).toBeNull();

    // Prisma error handling: P2002 -> 409 CONFLICT, P2003 -> 400 INVALID_REFERENCE, unexpected P2010 -> 500
    harness.state.nextTaskError = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: '6.6.0' }
    );
    const conflictErr = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ title: 'Conflict Err' });
    expect(conflictErr.status).toBe(409);
    expect(conflictErr.body.error.code).toBe('CONFLICT');

    harness.state.nextTaskError = new Prisma.PrismaClientKnownRequestError(
      'Foreign key constraint failed',
      { code: 'P2003', clientVersion: '6.6.0' }
    );
    const fkErr = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ title: 'FK Err' });
    expect(fkErr.status).toBe(400);
    expect(fkErr.body.error.code).toBe('INVALID_REFERENCE');

    harness.state.nextTaskError = new Prisma.PrismaClientKnownRequestError(
      'Unexpected DB failure',
      { code: 'P2010', clientVersion: '6.6.0', meta: { code: '42P01', message: 'missing' } }
    );
    const dbErr = await accountA.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ title: 'DB Err' });
    expect(dbErr.status).toBe(500);
    expect(dbErr.body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });
});
