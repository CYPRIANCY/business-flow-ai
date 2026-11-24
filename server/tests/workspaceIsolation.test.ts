import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { createAuthRouter } from '../src/modules/auth/auth.routes.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { EmailService } from '../src/modules/email/email.service.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from '../src/modules/email/email.types.js';
import { asyncHandler } from '../src/utils/asyncHandler.js';
import { AppError } from '../src/utils/AppError.js';
import { validateSameWorkspaceLinks } from '../src/utils/workspaceScope.js';
import { createMockAuthDatabase } from './helpers/mockAuthDb.js';

const TEST_SECRET = 'workspace-isolation-test-secret-32-chars-minimum';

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

describe('Milestone 2: Multi-Tenant Workspace Isolation', () => {
  it('isolates User A and User B workspaces, ignores forged businessId, and blocks cross-workspace resource & link access', async () => {
    process.env.SESSION_SECRET = TEST_SECRET;
    process.env.COOKIE_SECURE = 'false';
    process.env.APP_URL = 'http://localhost:3000';

    const { state, prismaMock } = createMockAuthDatabase();
    const provider = new CapturingEmailProvider();
    const authService = new AuthService(
      prismaMock,
      new EmailService(provider),
      () => TEST_SECRET,
      () => 'http://localhost:3000'
    );
    const { requireAuth, requireWorkspace } = createAuthMiddleware(prismaMock, () => TEST_SECRET);

    const authRouter = createAuthRouter({
      authService,
      requireAuthMiddleware: requireAuth,
      requireWorkspaceMiddleware: requireWorkspace,
    });

    // Mount workspace-scoped test probes (simulating customers, enquiries, tasks, follow-ups)
    // without modifying production routes.
    const probeRouter = express.Router();
    probeRouter.use(requireAuth, requireWorkspace);
    probeRouter.get(
      '/resources/:type/:id',
      asyncHandler(async (req, res) => {
        const businessId = req.auth!.businessId;
        const { type, id } = req.params;
        const collection =
          type === 'customers'
            ? state.customers
            : type === 'enquiries'
              ? state.enquiries
              : type === 'tasks'
                ? state.tasks
                : state.followUps;
        const found = collection.find((item) => item.id === id && item.businessId === businessId);
        if (!found) {
          throw new AppError('Resource not found.', 404, 'RESOURCE_NOT_FOUND');
        }
        return res.status(200).json({ success: true, data: found });
      })
    );
    probeRouter.post(
      '/link-check',
      asyncHandler(async (req, res) => {
        await validateSameWorkspaceLinks(prismaMock, req.auth!.businessId, req.body);
        return res.status(200).json({ success: true, data: { valid: true } });
      })
    );
    const extraApi = express.Router();
    extraApi.use('/test-isolation', probeRouter);

    const app = createApp({
      authRouter,
      extraApiRouter: extraApi,
      cookieSecret: TEST_SECRET,
    });

    // Register & verify Agency A
    await request(app).post('/api/v1/auth/register').send({
      name: 'Owner A',
      email: 'owner-a@agency.ng',
      password: 'Password123',
      businessName: 'Agency Alpha',
    });
    const tokenA = decodeURIComponent(provider.messages[0].text.match(/token=([^\s]+)/)![1]);
    await request(app).get('/api/v1/auth/verify-email').query({ token: tokenA });

    // Register & verify Agency B
    await request(app).post('/api/v1/auth/register').send({
      name: 'Owner B',
      email: 'owner-b@agency.ng',
      password: 'Password123',
      businessName: 'Agency Beta',
    });
    const tokenB = decodeURIComponent(provider.messages[2].text.match(/token=([^\s]+)/)![1]);
    await request(app).get('/api/v1/auth/verify-email').query({ token: tokenB });

    const agentA = request.agent(app);
    const agentB = request.agent(app);

    const loginA = await agentA.post('/api/v1/auth/login').send({
      email: 'owner-a@agency.ng',
      password: 'Password123',
    });
    const loginB = await agentB.post('/api/v1/auth/login').send({
      email: 'owner-b@agency.ng',
      password: 'Password123',
    });

    const bizA = loginA.body.data.workspace.id;
    const bizB = loginB.body.data.workspace.id;
    expect(bizA).not.toBe(bizB);

    // Seed workspace-owned records in B and A
    state.customers.push(
      { id: 'cust_a', businessId: bizA, name: 'Customer A' },
      { id: 'cust_b', businessId: bizB, name: 'Customer B' }
    );
    state.enquiries.push({ id: 'enq_b', businessId: bizB, title: 'Enquiry B' });
    state.tasks.push({ id: 'task_b', businessId: bizB, title: 'Task B' });
    state.followUps.push({ id: 'fu_b', businessId: bizB, notes: 'FollowUp B' });

    // Forged businessId in query/header does not switch User A into Workspace B
    const meA = await agentA
      .get('/api/v1/auth/me')
      .query({ businessId: bizB })
      .set('x-business-id', bizB);
    expect(meA.status).toBe(200);
    expect(meA.body.data.workspace.id).toBe(bizA);

    // User A can access own customer, but receives 404 for User B's customer, enquiry, task, and follow-up
    const ownCustomer = await agentA.get('/api/v1/test-isolation/resources/customers/cust_a');
    expect(ownCustomer.status).toBe(200);

    for (const [type, id] of [
      ['customers', 'cust_b'],
      ['enquiries', 'enq_b'],
      ['tasks', 'task_b'],
      ['follow-ups', 'fu_b'],
    ]) {
      const crossRes = await agentA.get(`/api/v1/test-isolation/resources/${type}/${id}`);
      expect(crossRes.status).toBe(404);
    }

    // Linked records cannot cross workspace boundaries
    const crossCustomerLink = await agentA
      .post('/api/v1/test-isolation/link-check')
      .send({ customerId: 'cust_b' });
    expect(crossCustomerLink.status).toBe(404);

    const crossEnquiryLink = await agentA
      .post('/api/v1/test-isolation/link-check')
      .send({ enquiryId: 'enq_b' });
    expect(crossEnquiryLink.status).toBe(404);

    const crossTaskLink = await agentA
      .post('/api/v1/test-isolation/link-check')
      .send({ taskId: 'task_b' });
    expect(crossTaskLink.status).toBe(404);

    const validSameWorkspaceLink = await agentA
      .post('/api/v1/test-isolation/link-check')
      .send({ customerId: 'cust_a' });
    expect(validSameWorkspaceLink.status).toBe(200);
  });
});
