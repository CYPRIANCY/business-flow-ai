import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityService } from '../src/modules/activity/activity.service.js';
import { CustomersService } from '../src/modules/customers/customers.service.js';
import { EnquiriesService } from '../src/modules/enquiries/enquiries.service.js';
import { FollowUpsService } from '../src/modules/follow-ups/followUps.service.js';
import { TasksService } from '../src/modules/tasks/tasks.service.js';

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL?.trim());

describe.skipIf(!hasTestDatabase)(
  'Stage 3 PostgreSQL Integration Tests: Enquiries (requires TEST_DATABASE_URL)',
  () => {
    let testPrisma: PrismaClient;
    let customersService: CustomersService;
    let enquiriesService: EnquiriesService;
    let tasksService: TasksService;
    let followUpsService: FollowUpsService;
    let activityService: ActivityService;

    beforeAll(async () => {
      testPrisma = new PrismaClient({
        datasources: { db: { url: process.env.TEST_DATABASE_URL } },
      });
      await testPrisma.$connect();
      customersService = new CustomersService(testPrisma);
      enquiriesService = new EnquiriesService(testPrisma);
      tasksService = new TasksService(testPrisma);
      followUpsService = new FollowUpsService(testPrisma);
      activityService = new ActivityService(testPrisma);
    });

    afterAll(async () => {
      await testPrisma?.$disconnect();
    });

    it('persists Decimal(14,2) enquiries, preserves archived customer links, isolates workspaces, and groups currency totals in PostgreSQL', async () => {
      const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const bizA = await testPrisma.business.create({
        data: { name: `Enquiry Int A ${suffix}`, defaultCurrency: 'NGN' },
      });
      const bizB = await testPrisma.business.create({
        data: { name: `Enquiry Int B ${suffix}`, defaultCurrency: 'USD' },
      });
      const userA = await testPrisma.user.create({
        data: {
          name: 'Owner Int A',
          email: `enq-owner-a-${suffix}@agency.ng`,
          passwordHash: 'not-used-in-service-test',
        },
      });

      try {
        const customerA = await customersService.create(bizA.id, userA.id, {
          name: 'Tunde Bakare',
          phone: '+2348034128890',
          companyName: 'Verve Foods',
        });

        const enqNgn = await enquiriesService.create(bizA.id, userA.id, 'NGN', {
          customerId: customerA.id,
          title: 'Annual Brand Campaign',
          source: 'Referral',
          status: 'NEW',
          estimatedValue: '250000.50' as any,
        });
        expect(enqNgn.currency).toBe('NGN');
        expect(enqNgn.estimatedValue).toBe('250000.50');

        const enqUsd = await enquiriesService.create(bizA.id, userA.id, 'NGN', {
          prospectName: 'Sarah Connor',
          title: 'International Ad Buy',
          source: 'Website',
          status: 'QUOTATION_SENT',
          currency: 'USD',
          estimatedValue: '1250.25' as any,
        });

        // Cross-workspace getById must fail with 404
        await expect(enquiriesService.getById(bizB.id, enqNgn.id)).rejects.toMatchObject({
          statusCode: 404,
          code: 'ENQUIRY_NOT_FOUND',
        });

        // Archive customerA -> existing enquiry stays readable and updatable
        await customersService.update(bizA.id, userA.id, customerA.id, { archived: true });
        const updatedEnq = await enquiriesService.update(bizA.id, userA.id, enqNgn.id, {
          status: 'LOST',
          lostReason: 'Budget frozen by finance team.',
        });
        expect(updatedEnq.status).toBe('LOST');
        expect(updatedEnq.customer?.archivedAt).not.toBeNull();

        // Listed currencyTotals keep NGN and USD strictly separate
        const listRes = await enquiriesService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          sortBy: 'receivedAt',
          sortOrder: 'desc',
        });
        expect(listRes.currencyTotals).toEqual(
          expect.arrayContaining([
            { currency: 'NGN', totalAmount: '250000.50', count: 1 },
            { currency: 'USD', totalAmount: '1250.25', count: 1 },
          ])
        );

        // PostgreSQL CHECK constraint rejects negative estimated_value
        await expect(
          testPrisma.enquiry.create({
            data: {
              businessId: bizA.id,
              prospectName: 'Negative Test',
              title: 'Constraint Probe',
              source: 'Direct',
              estimatedValue: '-1.00',
              currency: 'NGN',
            },
          })
        ).rejects.toThrow();

        const events = await activityService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          entityType: 'ENQUIRY',
          entityId: enqNgn.id,
          sortOrder: 'asc',
        });
        expect(events.items.map((e) => e.action)).toEqual([
          'ENQUIRY_CREATED',
          'ENQUIRY_UPDATED',
        ]);
        expect(enqUsd.currency).toBe('USD');
      } finally {
        await testPrisma.business.deleteMany({ where: { id: { in: [bizA.id, bizB.id] } } });
        await testPrisma.user.deleteMany({ where: { id: userA.id } });
      }
    });

    it('converts prospect enquiries atomically in PostgreSQL, propagates customerId to tasks and direct/task-only follow-ups, and blocks concurrent conversion with FOR UPDATE', async () => {
      const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const bizA = await testPrisma.business.create({
        data: { name: `Convert Int A ${suffix}`, defaultCurrency: 'NGN' },
      });
      const bizB = await testPrisma.business.create({
        data: { name: `Convert Int B ${suffix}`, defaultCurrency: 'USD' },
      });
      const userA = await testPrisma.user.create({
        data: {
          name: 'Convert Owner A',
          email: `conv-owner-a-${suffix}@agency.ng`,
          passwordHash: 'not-used-in-service-test',
        },
      });

      try {
        const prospectEnq = await enquiriesService.create(bizA.id, userA.id, 'NGN', {
          prospectName: 'Seyi Balogun',
          prospectPhone: '+2348091234567',
          prospectEmail: 'seyi@balogun.ng',
          prospectCompany: 'Balogun Studios',
          title: 'Brand Retainer 2026',
          source: 'Referral',
          status: 'QUOTATION_SENT',
        });

        const unrelatedEnq = await enquiriesService.create(bizA.id, userA.id, 'NGN', {
          prospectName: 'Unrelated Lead',
          prospectPhone: '+2348090000001',
          title: 'Unrelated Deal',
          source: 'Direct',
          status: 'NEW',
        });

        const task1 = await tasksService.create(bizA.id, userA.id, {
          enquiryId: prospectEnq.id,
          title: 'Prepare contract',
          status: 'OPEN',
          priority: 'HIGH',
        });
        const unrelatedTask = await tasksService.create(bizA.id, userA.id, {
          enquiryId: unrelatedEnq.id,
          title: 'Unrelated task',
          status: 'OPEN',
          priority: 'LOW',
        });

        const directFu = await followUpsService.create(bizA.id, userA.id, {
          enquiryId: prospectEnq.id,
          dueAt: new Date('2026-12-01T10:00:00.000Z'),
          status: 'PENDING',
          notes: 'Direct follow-up',
        });
        const taskOnlyFu = await followUpsService.create(bizA.id, userA.id, {
          taskId: task1.id,
          dueAt: new Date('2026-12-02T10:00:00.000Z'),
          status: 'PENDING',
          notes: 'Task-only follow-up',
        });
        const unrelatedFu = await followUpsService.create(bizA.id, userA.id, {
          enquiryId: unrelatedEnq.id,
          dueAt: new Date('2026-12-03T10:00:00.000Z'),
          status: 'PENDING',
          notes: 'Unrelated follow-up',
        });

        // Cross-workspace conversion must fail with 404
        await expect(
          enquiriesService.convertToCustomer(bizB.id, userA.id, prospectEnq.id, {})
        ).rejects.toMatchObject({
          statusCode: 404,
          code: 'ENQUIRY_NOT_FOUND',
        });

        // Concurrent conversion attempts: PostgreSQL FOR UPDATE ensures 1 succeeds and 1 throws 409
        const settled = await Promise.allSettled([
          enquiriesService.convertToCustomer(bizA.id, userA.id, prospectEnq.id, {}),
          enquiriesService.convertToCustomer(bizA.id, userA.id, prospectEnq.id, {}),
        ]);

        const fulfilled = settled.filter((r) => r.status === 'fulfilled');
        const rejected = settled.filter((r) => r.status === 'rejected');
        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
          statusCode: 409,
          code: 'ENQUIRY_ALREADY_LINKED',
        });

        const result = (fulfilled[0] as PromiseFulfilledResult<any>).value;
        expect(result.linkedRecordsUpdated).toEqual({ tasks: 1, followUps: 2 });
        expect(result.enquiry.customerId).toBe(result.customer.id);
        expect(result.enquiry.status).toBe('QUOTATION_SENT');
        expect(result.enquiry.prospectName).toBeNull();
        expect(result.enquiry.prospectPhone).toBeNull();
        expect(result.enquiry.prospectEmail).toBeNull();
        expect(result.enquiry.prospectCompany).toBeNull();

        const customersInBiz = await testPrisma.customer.findMany({
          where: { businessId: bizA.id },
        });
        expect(customersInBiz).toHaveLength(1);

        const refreshedTask1 = await testPrisma.task.findUnique({ where: { id: task1.id } });
        const refreshedUnrelatedTask = await testPrisma.task.findUnique({
          where: { id: unrelatedTask.id },
        });
        expect(refreshedTask1?.customerId).toBe(result.customer.id);
        expect(refreshedUnrelatedTask?.customerId).toBeNull();

        const refreshedDirectFu = await testPrisma.followUp.findUnique({
          where: { id: directFu.id },
        });
        const refreshedTaskOnlyFu = await testPrisma.followUp.findUnique({
          where: { id: taskOnlyFu.id },
        });
        const refreshedUnrelatedFu = await testPrisma.followUp.findUnique({
          where: { id: unrelatedFu.id },
        });
        expect(refreshedDirectFu?.customerId).toBe(result.customer.id);
        expect(refreshedTaskOnlyFu?.customerId).toBe(result.customer.id);
        expect(refreshedUnrelatedFu?.customerId).toBeNull();

        const custEvents = await activityService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          entityType: 'CUSTOMER',
          entityId: result.customer.id,
          sortOrder: 'asc',
        });
        expect(custEvents.items).toHaveLength(1);
        expect(custEvents.items[0].metadata).toMatchObject({
          convertedFromEnquiryId: prospectEnq.id,
        });

        const enqEvents = await activityService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          entityType: 'ENQUIRY',
          entityId: prospectEnq.id,
          sortOrder: 'asc',
        });
        const convEvent = enqEvents.items.find(
          (e) => e.action === 'ENQUIRY_CONVERTED_TO_CUSTOMER'
        );
        expect(convEvent?.metadata).toMatchObject({
          customerId: result.customer.id,
          linkedTasksUpdated: 1,
          linkedFollowUpsUpdated: 2,
          previousProspect: {
            name: 'Seyi Balogun',
            phone: '+2348091234567',
            email: 'seyi@balogun.ng',
            company: 'Balogun Studios',
          },
        });
      } finally {
        await testPrisma.business.deleteMany({ where: { id: { in: [bizA.id, bizB.id] } } });
        await testPrisma.user.deleteMany({ where: { id: userA.id } });
      }
    });
  }
);
