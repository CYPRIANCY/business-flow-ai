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
import { createFollowUpsRouter } from '../src/modules/follow-ups/followUps.routes.js';
import { FollowUpsService } from '../src/modules/follow-ups/followUps.service.js';
import { createTasksRouter } from '../src/modules/tasks/tasks.routes.js';
import { TasksService } from '../src/modules/tasks/tasks.service.js';
import { createMockAuthDatabase } from './helpers/mockAuthDb.js';

const TEST_SECRET = 'follow-ups-module-test-secret-32-chars-minimum';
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

function buildFollowUpsHarness() {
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
  harness: ReturnType<typeof buildFollowUpsHarness>,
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

describe('Stage 5: Follow-ups Module', () => {
  let harness: ReturnType<typeof buildFollowUpsHarness>;

  beforeEach(() => {
    harness = buildFollowUpsHarness();
  });

  it('requires authentication and verified email across all Follow-up endpoints', async () => {
    expect((await request(harness.app).get('/api/v1/follow-ups')).status).toBe(401);
    expect((await request(harness.app).get('/api/v1/follow-ups/fu_1')).status).toBe(401);
    expect(
      (
        await request(harness.app)
          .post('/api/v1/follow-ups')
          .set('Origin', ORIGIN)
          .send({ customerId: 'cust_1', dueAt: new Date().toISOString() })
      ).status
    ).toBe(401);
    expect(
      (
        await request(harness.app)
          .patch('/api/v1/follow-ups/fu_1')
          .set('Origin', ORIGIN)
          .send({ notes: 'Called' })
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
      .get('/api/v1/follow-ups')
      .set('Cookie', [signedCookie]);
    expect(unverifiedGet.status).toBe(403);
    expect(unverifiedGet.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('enforces parent presence, customer inheritance, Task parent consistency, and archived-parent rules', async () => {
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
    const archivedCustRes = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Archived Client', phone: '+2348012340000' });

    const cust1Id = cust1Res.body.data.id as string;
    const cust2Id = cust2Res.body.data.id as string;
    const archivedCustId = archivedCustRes.body.data.id as string;

    const enq1Res = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ customerId: cust1Id, title: 'Retail Packaging Rollout', source: 'Referral' });
    const prospectEnqRes = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ prospectName: 'Seyi Adeyemi', title: 'Microsite Launch', source: 'Instagram' });
    const archivedEnqRes = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ prospectName: 'Old Prospect', title: 'Archived Deal', source: 'Email' });

    const enq1Id = enq1Res.body.data.id as string;
    const prospectEnqId = prospectEnqRes.body.data.id as string;
    const archivedEnqId = archivedEnqRes.body.data.id as string;

    const task1Res = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enq1Id, title: 'Send mockup deck' });
    const prospectTaskRes = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ enquiryId: prospectEnqId, title: 'Discovery call' });
    const archivedTaskRes = await account.agent
      .post('/api/v1/tasks')
      .set('Origin', ORIGIN)
      .send({ title: 'Archived task' });

    const task1Id = task1Res.body.data.id as string;
    const prospectTaskId = prospectTaskRes.body.data.id as string;
    const archivedTaskId = archivedTaskRes.body.data.id as string;

    await account.agent
      .patch(`/api/v1/customers/${archivedCustId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    await account.agent
      .patch(`/api/v1/enquiries/${archivedEnqId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    await account.agent
      .patch(`/api/v1/tasks/${archivedTaskId}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });

    const due1 = '2026-11-25T10:00:00.000Z';

    // 1. Reject standalone follow-up without any parent
    const noParent = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ dueAt: due1, notes: 'Standalone check-in' });
    expect(noParent.status).toBe(400);
    expect(noParent.body.error.code).toBe('VALIDATION_ERROR');

    // 2. Customer-only follow-up
    const custFollowUp = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ customerId: cust1Id, dueAt: due1, notes: '  Check invoice status.  ' });
    expect(custFollowUp.status).toBe(201);
    expect(custFollowUp.body.data).toMatchObject({
      customerId: cust1Id,
      enquiryId: null,
      taskId: null,
      status: 'PENDING',
      notes: 'Check invoice status.',
      completedAt: null,
    });

    // 3. Enquiry-linked follow-up automatically inherits customerId
    const enqInherited = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enq1Id, dueAt: due1, notes: 'Follow up on quote' });
    expect(enqInherited.status).toBe(201);
    expect(enqInherited.body.data.customerId).toBe(cust1Id);
    expect(enqInherited.body.data.enquiryId).toBe(enq1Id);

    // 4. Prospect enquiry follow-up keeps customerId null
    const prospectFollowUp = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: prospectEnqId, dueAt: due1 });
    expect(prospectFollowUp.status).toBe(201);
    expect(prospectFollowUp.body.data.enquiryId).toBe(prospectEnqId);
    expect(prospectFollowUp.body.data.customerId).toBeNull();

    // 5. Task-only and consistent multi-parent follow-ups succeed
    const taskOnly = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ taskId: task1Id, dueAt: due1 });
    expect(taskOnly.status).toBe(201);
    expect(taskOnly.body.data.taskId).toBe(task1Id);

    const multiConsistent = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ customerId: cust1Id, enquiryId: enq1Id, taskId: task1Id, dueAt: due1 });
    expect(multiConsistent.status).toBe(201);
    expect(multiConsistent.body.data).toMatchObject({
      customerId: cust1Id,
      enquiryId: enq1Id,
      taskId: task1Id,
    });

    // 6. Reject LINK_MISMATCH combinations (Customer/Enquiry and Task parent conflicts)
    for (const mismatchedPayload of [
      { customerId: cust2Id, enquiryId: enq1Id, dueAt: due1 },
      { customerId: cust1Id, enquiryId: prospectEnqId, dueAt: due1 },
      { customerId: cust2Id, taskId: task1Id, dueAt: due1 },
      { enquiryId: prospectEnqId, taskId: task1Id, dueAt: due1 },
      { customerId: cust1Id, taskId: prospectTaskId, dueAt: due1 },
    ]) {
      const res = await account.agent
        .post('/api/v1/follow-ups')
        .set('Origin', ORIGIN)
        .send(mismatchedPayload);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('LINK_MISMATCH');
    }

    // 7. Reject linking to archived Customer, Enquiry, or Task on create and PATCH reassignment
    const archCustErr = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ customerId: archivedCustId, dueAt: due1 });
    expect(archCustErr.status).toBe(400);
    expect(archCustErr.body.error.code).toBe('ARCHIVED_CUSTOMER_LINK');

    const archEnqErr = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: archivedEnqId, dueAt: due1 });
    expect(archEnqErr.status).toBe(400);
    expect(archEnqErr.body.error.code).toBe('ARCHIVED_ENQUIRY_LINK');

    const archTaskErr = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ taskId: archivedTaskId, dueAt: due1 });
    expect(archTaskErr.status).toBe(400);
    expect(archTaskErr.body.error.code).toBe('ARCHIVED_TASK_LINK');

    const patchArchivedTask = await account.agent
      .patch(`/api/v1/follow-ups/${custFollowUp.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ taskId: archivedTaskId });
    expect(patchArchivedTask.status).toBe(400);
    expect(patchArchivedTask.body.error.code).toBe('ARCHIVED_TASK_LINK');

    // 8. Archive multiConsistent's parents AFTER creation -> remains readable & allows unrelated edits
    await account.agent
      .patch(`/api/v1/tasks/${task1Id}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    await account.agent
      .patch(`/api/v1/enquiries/${enq1Id}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });
    await account.agent
      .patch(`/api/v1/customers/${cust1Id}`)
      .set('Origin', ORIGIN)
      .send({ archived: true });

    const readAfterArchive = await account.agent.get(
      `/api/v1/follow-ups/${multiConsistent.body.data.id}`
    );
    expect(readAfterArchive.status).toBe(200);
    expect(readAfterArchive.body.data.customer.archivedAt).not.toBeNull();
    expect(readAfterArchive.body.data.enquiry.archivedAt).not.toBeNull();
    expect(readAfterArchive.body.data.task.archivedAt).not.toBeNull();

    const unrelatedPatchAfterArchive = await account.agent
      .patch(`/api/v1/follow-ups/${multiConsistent.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ notes: 'Left voicemail after archiving.' });
    expect(unrelatedPatchAfterArchive.status).toBe(200);
    expect(unrelatedPatchAfterArchive.body.data.notes).toBe(
      'Left voicemail after archiving.'
    );
  });

  it('synchronizes Enquiry.nextFollowUpAt across create, reschedule, complete, cancel, move between Enquiries, and prospect Enquiries', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const custRes = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({ name: 'Bola Ade', phone: '+2348012345678' });
    const custId = custRes.body.data.id as string;

    const enq1Res = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ customerId: custId, title: 'Enquiry One', source: 'Referral' });
    const enq2Res = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ prospectName: 'Prospect Lead', title: 'Enquiry Two', source: 'Website' });

    const enq1Id = enq1Res.body.data.id as string;
    const enq2Id = enq2Res.body.data.id as string;

    const d1 = '2026-11-22T09:00:00.000Z';
    const d2 = '2026-11-24T09:00:00.000Z';
    const d3 = '2026-11-26T09:00:00.000Z';
    const d4 = '2026-11-28T09:00:00.000Z';

    // 1. First pending follow-up on enq1 (d2) -> nextFollowUpAt = d2
    const fuA = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enq1Id, dueAt: d2, notes: 'First check-in' });
    expect(fuA.status).toBe(201);
    expect(fuA.body.data.enquiry.nextFollowUpAt).toBe(d2);

    // 2. Second pending follow-up earlier (d1) -> nextFollowUpAt updates to d1
    const fuB = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enq1Id, dueAt: d1, notes: 'Urgent callback' });
    expect(fuB.body.data.enquiry.nextFollowUpAt).toBe(d1);

    // 3. Third pending follow-up later (d4) -> does NOT replace earlier d1
    const fuC = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enq1Id, dueAt: d4, notes: 'Later follow-up' });
    expect(fuC.body.data.enquiry.nextFollowUpAt).toBe(d1);

    // 4. Reschedule earliest fuB (d1 -> d3) -> status stays PENDING and nextFollowUpAt becomes d2
    const rescheduleFuB = await account.agent
      .patch(`/api/v1/follow-ups/${fuB.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ dueAt: d3 });
    expect(rescheduleFuB.status).toBe(200);
    expect(rescheduleFuB.body.data.status).toBe('PENDING');
    expect(rescheduleFuB.body.data.enquiry.nextFollowUpAt).toBe(d2);

    // 5. Complete earliest fuA (d2) -> sets completedAt, updates nextFollowUpAt to d3
    const completeFuA = await account.agent
      .patch(`/api/v1/follow-ups/${fuA.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ status: 'COMPLETED', outcome: 'Spoke with CFO, sending revised deck.' });
    expect(completeFuA.status).toBe(200);
    expect(completeFuA.body.data.status).toBe('COMPLETED');
    const completedTimestamp = completeFuA.body.data.completedAt as string;
    expect(completedTimestamp).not.toBeNull();
    expect(completeFuA.body.data.enquiry.nextFollowUpAt).toBe(d3);

    // 5b. Unrelated edit to completed fuA preserves exact completedAt
    const editCompletedFuA = await account.agent
      .patch(`/api/v1/follow-ups/${fuA.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ notes: 'Updated internal memo' });
    expect(editCompletedFuA.status).toBe(200);
    expect(editCompletedFuA.body.data.status).toBe('COMPLETED');
    expect(editCompletedFuA.body.data.completedAt).toBe(completedTimestamp);

    // 6. Move fuB (d3) from enq1 to prospect enq2 -> clears enq1 back to d4, sets prospect enq2.nextFollowUpAt to d3 and customerId to null
    const moveToEnq2 = await account.agent
      .patch(`/api/v1/follow-ups/${fuB.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ enquiryId: enq2Id });
    expect(moveToEnq2.status).toBe(200);
    expect(moveToEnq2.body.data.enquiryId).toBe(enq2Id);
    expect(moveToEnq2.body.data.customerId).toBeNull();
    expect(moveToEnq2.body.data.enquiry.nextFollowUpAt).toBe(d3);

    const checkEnq1AfterMove = await account.agent.get(`/api/v1/enquiries/${enq1Id}`);
    expect(checkEnq1AfterMove.body.data.nextFollowUpAt).toBe(d4);

    // 7. Cancel remaining fuC (d4) on enq1 -> enq1.nextFollowUpAt becomes null
    const cancelFuC = await account.agent
      .patch(`/api/v1/follow-ups/${fuC.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ status: 'CANCELLED', outcome: 'Client paused project' });
    expect(cancelFuC.status).toBe(200);
    expect(cancelFuC.body.data.status).toBe('CANCELLED');
    expect(cancelFuC.body.data.enquiry.nextFollowUpAt).toBeNull();

    // 8. Move fuB away from prospect enq2 (set enquiryId: null, customerId: custId) -> enq2.nextFollowUpAt becomes null even while fuB stays PENDING
    const moveAwayFromEnq2 = await account.agent
      .patch(`/api/v1/follow-ups/${fuB.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ enquiryId: null, customerId: custId });
    expect(moveAwayFromEnq2.status).toBe(200);
    expect(moveAwayFromEnq2.body.data.status).toBe('PENDING');
    expect(moveAwayFromEnq2.body.data.enquiryId).toBeNull();
    expect(moveAwayFromEnq2.body.data.customerId).toBe(custId);

    const checkEnq2AfterMoveAway = await account.agent.get(`/api/v1/enquiries/${enq2Id}`);
    expect(checkEnq2AfterMoveAway.body.data.nextFollowUpAt).toBeNull();

    // 9. Reopening completed fuA clears completedAt and restores enq1.nextFollowUpAt to d2
    const reopenFuA = await account.agent
      .patch(`/api/v1/follow-ups/${fuA.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ status: 'PENDING' });
    expect(reopenFuA.status).toBe(200);
    expect(reopenFuA.body.data.completedAt).toBeNull();
    expect(reopenFuA.body.data.enquiry.nextFollowUpAt).toBe(d2);

    // Verify Activity actions recorded for fuA and fuC
    const fuAActivity = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'FOLLOW_UP', entityId: fuA.body.data.id, sortOrder: 'asc' });
    expect(fuAActivity.body.data.items.map((a: any) => a.action)).toEqual([
      'FOLLOW_UP_CREATED',
      'FOLLOW_UP_COMPLETED',
      'FOLLOW_UP_UPDATED',
      'FOLLOW_UP_UPDATED',
    ]);

    const fuCActivity = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'FOLLOW_UP', entityId: fuC.body.data.id, sortOrder: 'asc' });
    expect(fuCActivity.body.data.items.map((a: any) => a.action)).toEqual([
      'FOLLOW_UP_CREATED',
      'FOLLOW_UP_CANCELLED',
    ]);
  });

  it('supports pagination, filtering, search, allowlisted sorting, CANCELLED exclusion from overdue, and rejects invalid requests & DELETE', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Agency',
    });

    const cust = await account.agent
      .post('/api/v1/customers')
      .set('Origin', ORIGIN)
      .send({
        name: 'Ngozi Nwosu',
        phone: '+2348011122233',
        companyName: 'Apex Energy',
      });
    const custId = cust.body.data.id as string;

    const enq = await account.agent
      .post('/api/v1/enquiries')
      .set('Origin', ORIGIN)
      .send({ customerId: custId, title: 'Solar Fleet Quote', source: 'Referral' });
    const enqId = enq.body.data.id as string;

    const pastDue = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const futureDue1 = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const futureDue2 = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();

    const f1 = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqId, dueAt: pastDue, notes: 'Overdue pricing check' });
    const f2 = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqId, dueAt: pastDue, status: 'CANCELLED', notes: 'Cancelled call' });
    const f3 = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ customerId: custId, dueAt: futureDue1, notes: 'Contract review' });
    const f4 = await account.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({
        customerId: custId,
        dueAt: futureDue2,
        status: 'COMPLETED',
        outcome: 'Signed SLA',
      });

    // overdue=true returns only f1 (PENDING + past due), NOT cancelled f2
    const overdueRes = await account.agent
      .get('/api/v1/follow-ups')
      .query({ overdue: 'true' });
    expect(overdueRes.status).toBe(200);
    expect(overdueRes.body.data.items.map((f: any) => f.id)).toEqual([f1.body.data.id]);

    // Filter by status + search across outcome/customer/enquiry
    const searchCompany = await account.agent
      .get('/api/v1/follow-ups')
      .query({ search: 'apex', status: 'COMPLETED' });
    expect(searchCompany.body.data.items.map((f: any) => f.id)).toEqual([f4.body.data.id]);

    const searchEnquiry = await account.agent
      .get('/api/v1/follow-ups')
      .query({ search: 'solar fleet', status: 'PENDING' });
    expect(searchEnquiry.body.data.items.map((f: any) => f.id)).toEqual([f1.body.data.id]);

    // Due range + pagination + allowlisted sort
    const rangeList = await account.agent.get('/api/v1/follow-ups').query({
      dueFrom: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      dueTo: new Date(Date.now() + 96 * 60 * 60 * 1000).toISOString(),
      sortBy: 'dueAt',
      sortOrder: 'asc',
      page: 1,
      pageSize: 1,
    });
    expect(rangeList.status).toBe(200);
    expect(rangeList.body.data.items.map((f: any) => f.id)).toEqual([f3.body.data.id]);
    expect(rangeList.body.data.meta.total).toBe(2);

    // Reject invalid range, invalid sortBy, invalid date, invalid status, empty PATCH, forged fields, and DELETE
    expect(
      (
        await account.agent
          .get('/api/v1/follow-ups')
          .query({ dueFrom: futureDue2, dueTo: pastDue })
      ).status
    ).toBe(400);
    expect(
      (await account.agent.get('/api/v1/follow-ups').query({ sortBy: 'businessId' })).status
    ).toBe(400);
    expect(
      (
        await account.agent
          .post('/api/v1/follow-ups')
          .set('Origin', ORIGIN)
          .send({ customerId: custId, dueAt: 'not-a-date' })
      ).status
    ).toBe(400);
    expect(
      (
        await account.agent
          .patch(`/api/v1/follow-ups/${f1.body.data.id}`)
          .set('Origin', ORIGIN)
          .send({ status: 'ARCHIVED' })
      ).status
    ).toBe(400);
    expect(
      (
        await account.agent
          .patch(`/api/v1/follow-ups/${f1.body.data.id}`)
          .set('Origin', ORIGIN)
          .send({})
      ).status
    ).toBe(400);

    // No-op update does NOT duplicate activity records
    const actBefore = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'FOLLOW_UP', entityId: f1.body.data.id });
    expect(actBefore.body.data.items).toHaveLength(1);

    const noOp = await account.agent
      .patch(`/api/v1/follow-ups/${f1.body.data.id}`)
      .set('Origin', ORIGIN)
      .send({ notes: 'Overdue pricing check' });
    expect(noOp.status).toBe(200);

    const actAfter = await account.agent
      .get('/api/v1/activity')
      .query({ entityType: 'FOLLOW_UP', entityId: f1.body.data.id });
    expect(actAfter.body.data.items).toHaveLength(1);

    // No DELETE endpoint exposed
    const deleteRes = await account.agent
      .delete(`/api/v1/follow-ups/${f2.body.data.id}`)
      .set('Origin', ORIGIN);
    expect(deleteRes.status).toBe(404);
  });

  it('enforces workspace isolation, CSRF checks, concurrency safety, atomic rollbacks on activity/sync failures, and Prisma error mapping', async () => {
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
      .send({ enquiryId: enqB.body.data.id, title: 'Beta Task' });

    const d1 = '2026-11-23T10:00:00.000Z';
    const d2 = '2026-11-27T10:00:00.000Z';

    const fuB = await accountB.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqB.body.data.id, dueAt: d1, notes: 'Beta secret follow-up' });
    const fuBId = fuB.body.data.id as string;

    // Cross-workspace parent references return 404
    const crossCust = await accountA.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ customerId: custB.body.data.id, dueAt: d1 });
    expect(crossCust.status).toBe(404);
    expect(crossCust.body.error.code).toBe('CUSTOMER_NOT_FOUND');

    const crossEnq = await accountA.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqB.body.data.id, dueAt: d1 });
    expect(crossEnq.status).toBe(404);
    expect(crossEnq.body.error.code).toBe('ENQUIRY_NOT_FOUND');

    const crossTask = await accountA.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ taskId: taskB.body.data.id, dueAt: d1 });
    expect(crossTask.status).toBe(404);
    expect(crossTask.body.error.code).toBe('TASK_NOT_FOUND');

    // Cross-workspace list, GET, PATCH return 404 (forged header ignored)
    const listA = await accountA.agent
      .get('/api/v1/follow-ups')
      .set('x-business-id', accountB.workspace.id);
    expect(listA.status).toBe(200);
    expect(listA.body.data.items).toHaveLength(0);

    expect((await accountA.agent.get(`/api/v1/follow-ups/${fuBId}`)).status).toBe(404);
    expect(
      (
        await accountA.agent
          .patch(`/api/v1/follow-ups/${fuBId}`)
          .set('Origin', ORIGIN)
          .send({ notes: 'Hijack' })
      ).status
    ).toBe(404);

    // Forged businessId / actorId / completedAt rejected strictly
    const forgedCreate = await accountB.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({
        enquiryId: enqB.body.data.id,
        dueAt: d2,
        businessId: accountA.workspace.id,
        actorId: accountA.user.id,
        completedAt: new Date().toISOString(),
      });
    expect(forgedCreate.status).toBe(400);
    expect(forgedCreate.body.error.code).toBe('VALIDATION_ERROR');

    // Same-origin CSRF checks
    expect(
      (
        await accountB.agent
          .post('/api/v1/follow-ups')
          .send({ enquiryId: enqB.body.data.id, dueAt: d2 })
      ).status
    ).toBe(403);
    expect(
      (
        await accountB.agent
          .patch(`/api/v1/follow-ups/${fuBId}`)
          .set('Origin', 'https://evil.example')
          .send({ notes: 'CSRF' })
      ).status
    ).toBe(403);

    // Atomic rollback when ActivityEvent recording fails (follow-up + Enquiry.nextFollowUpAt both roll back)
    const baselineFollowUps = harness.state.followUps.length;
    const baselineActivities = harness.state.activities.length;
    harness.state.failNextActivityCreate = true;
    const rollbackOnActCreate = await accountB.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqB.body.data.id, dueAt: '2026-11-21T08:00:00.000Z' });
    expect(rollbackOnActCreate.status).toBe(500);
    expect(harness.state.followUps).toHaveLength(baselineFollowUps);
    expect(harness.state.activities).toHaveLength(baselineActivities);
    expect((await accountB.agent.get(`/api/v1/enquiries/${enqB.body.data.id}`)).body.data.nextFollowUpAt).toBe(d1);

    // Atomic rollback when Enquiry synchronization fails on create & update
    harness.state.nextEnquiryError = new Error('Simulated Enquiry sync failure');
    const rollbackOnSyncCreate = await accountB.agent
      .post('/api/v1/follow-ups')
      .set('Origin', ORIGIN)
      .send({ enquiryId: enqB.body.data.id, dueAt: '2026-11-21T08:00:00.000Z' });
    expect(rollbackOnSyncCreate.status).toBe(500);
    expect(harness.state.followUps).toHaveLength(baselineFollowUps);
    expect(harness.state.activities).toHaveLength(baselineActivities);

    harness.state.nextEnquiryError = new Error('Simulated Enquiry sync failure');
    const rollbackOnSyncUpdate = await accountB.agent
      .patch(`/api/v1/follow-ups/${fuBId}`)
      .set('Origin', ORIGIN)
      .send({ status: 'COMPLETED' });
    expect(rollbackOnSyncUpdate.status).toBe(500);
    const fuBAfterRollback = await accountB.agent.get(`/api/v1/follow-ups/${fuBId}`);
    expect(fuBAfterRollback.body.data.status).toBe('PENDING');
    expect(fuBAfterRollback.body.data.completedAt).toBeNull();
    expect(fuBAfterRollback.body.data.enquiry.nextFollowUpAt).toBe(d1);

    // Concurrent creations targeting the same Enquiry serialize cleanly and yield exact earliest nextFollowUpAt
    const concurrentDates = [
      '2026-11-22T12:00:00.000Z',
      '2026-11-21T06:00:00.000Z',
      '2026-11-25T14:00:00.000Z',
    ];
    const concurrentResults = await Promise.all(
      concurrentDates.map((dueAt) =>
        accountB.agent
          .post('/api/v1/follow-ups')
          .set('Origin', ORIGIN)
          .send({ enquiryId: enqB.body.data.id, dueAt })
      )
    );
    expect(concurrentResults.every((r) => r.status === 201)).toBe(true);
    const enqAfterConcurrent = await accountB.agent.get(
      `/api/v1/enquiries/${enqB.body.data.id}`
    );
    expect(enqAfterConcurrent.body.data.nextFollowUpAt).toBe('2026-11-21T06:00:00.000Z');

    // Prisma error mapping on followUp operations
    harness.state.nextFollowUpError = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: '6.6.0' }
    );
    expect(
      (
        await accountB.agent
          .post('/api/v1/follow-ups')
          .set('Origin', ORIGIN)
          .send({ customerId: custB.body.data.id, dueAt: d2 })
      ).status
    ).toBe(409);

    harness.state.nextFollowUpError = new Prisma.PrismaClientKnownRequestError(
      'FK failed',
      { code: 'P2003', clientVersion: '6.6.0' }
    );
    expect(
      (
        await accountB.agent
          .post('/api/v1/follow-ups')
          .set('Origin', ORIGIN)
          .send({ customerId: custB.body.data.id, dueAt: d2 })
      ).status
    ).toBe(400);

    harness.state.nextFollowUpError = new Prisma.PrismaClientKnownRequestError(
      'Unexpected DB issue',
      { code: 'P2010', clientVersion: '6.6.0', meta: { code: '42P01', message: 'missing' } }
    );
    expect(
      (
        await accountB.agent
          .post('/api/v1/follow-ups')
          .set('Origin', ORIGIN)
          .send({ customerId: custB.body.data.id, dueAt: d2 })
      ).status
    ).toBe(500);
  });
});
