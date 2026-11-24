import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityService } from '../src/modules/activity/activity.service.js';
import { CustomersService } from '../src/modules/customers/customers.service.js';
import { EnquiriesService } from '../src/modules/enquiries/enquiries.service.js';
import { TasksService } from '../src/modules/tasks/tasks.service.js';

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL?.trim());

describe.skipIf(!hasTestDatabase)(
  'Stage 4 PostgreSQL Integration Tests: Tasks (requires TEST_DATABASE_URL)',
  () => {
    let testPrisma: PrismaClient;
    let customersService: CustomersService;
    let enquiriesService: EnquiriesService;
    let tasksService: TasksService;
    let activityService: ActivityService;

    beforeAll(async () => {
      testPrisma = new PrismaClient({
        datasources: { db: { url: process.env.TEST_DATABASE_URL } },
      });
      await testPrisma.$connect();
      customersService = new CustomersService(testPrisma);
      enquiriesService = new EnquiriesService(testPrisma);
      tasksService = new TasksService(testPrisma);
      activityService = new ActivityService(testPrisma);
    });

    afterAll(async () => {
      await testPrisma?.$disconnect();
    });

    it('persists tasks, enforces customer inheritance and LINK_MISMATCH, tracks completedAt, isolates workspaces, and records transactional activity in PostgreSQL', async () => {
      const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const bizA = await testPrisma.business.create({
        data: { name: `Task Int A ${suffix}`, defaultCurrency: 'NGN' },
      });
      const bizB = await testPrisma.business.create({
        data: { name: `Task Int B ${suffix}`, defaultCurrency: 'NGN' },
      });
      const userA = await testPrisma.user.create({
        data: {
          name: 'Owner Int A',
          email: `task-owner-a-${suffix}@agency.ng`,
          passwordHash: 'not-used-in-service-test',
        },
      });
      const userB = await testPrisma.user.create({
        data: {
          name: 'Owner Int B',
          email: `task-owner-b-${suffix}@agency.ng`,
          passwordHash: 'not-used-in-service-test',
        },
      });
      await testPrisma.businessMember.createMany({
        data: [
          { businessId: bizA.id, userId: userA.id, role: 'OWNER' },
          { businessId: bizB.id, userId: userB.id, role: 'OWNER' },
        ],
      });

      try {
        const cust1 = await customersService.create(bizA.id, userA.id, {
          name: 'Tunde Bakare',
          phone: '+2348034128890',
        });
        const cust2 = await customersService.create(bizA.id, userA.id, {
          name: 'Kemi Ade',
          phone: '+2348091112222',
        });
        const enq1 = await enquiriesService.create(bizA.id, userA.id, 'NGN', {
          customerId: cust1.id,
          title: 'Q4 Retainer',
          source: 'Referral',
          status: 'NEW',
        });

        // Customer inheritance from enquiry
        const created = await tasksService.create(bizA.id, userA.id, {
          enquiryId: enq1.id,
          assigneeId: userA.id,
          title: 'Send proposal deck',
          status: 'OPEN',
          priority: 'HIGH',
        });
        expect(created.customerId).toBe(cust1.id);

        // LINK_MISMATCH on mismatched customerId + enquiryId
        await expect(
          tasksService.create(bizA.id, userA.id, {
            customerId: cust2.id,
            enquiryId: enq1.id,
            title: 'Mismatched task',
            status: 'OPEN',
            priority: 'MEDIUM',
          })
        ).rejects.toMatchObject({ statusCode: 400, code: 'LINK_MISMATCH' });

        // Cross-workspace assignee blocked
        await expect(
          tasksService.create(bizA.id, userA.id, {
            assigneeId: userB.id,
            title: 'Cross workspace assignee',
            status: 'OPEN',
            priority: 'MEDIUM',
          })
        ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN_ASSIGNEE' });

        // Cross-workspace getById must fail with 404
        await expect(tasksService.getById(bizB.id, created.id)).rejects.toMatchObject({
          statusCode: 404,
          code: 'TASK_NOT_FOUND',
        });

        // Complete -> completedAt set -> Reopen -> completedAt cleared
        const completed = await tasksService.update(bizA.id, userA.id, created.id, {
          status: 'COMPLETED',
        });
        expect(completed.completedAt).not.toBeNull();

        const reopened = await tasksService.update(bizA.id, userA.id, created.id, {
          status: 'OPEN',
        });
        expect(reopened.completedAt).toBeNull();

        const events = await activityService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          entityType: 'TASK',
          entityId: created.id,
          sortOrder: 'asc',
        });
        expect(events.items.map((e) => e.action)).toEqual([
          'TASK_CREATED',
          'TASK_UPDATED',
          'TASK_UPDATED',
        ]);
      } finally {
        await testPrisma.business.deleteMany({ where: { id: { in: [bizA.id, bizB.id] } } });
        await testPrisma.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } });
      }
    });
  }
);
