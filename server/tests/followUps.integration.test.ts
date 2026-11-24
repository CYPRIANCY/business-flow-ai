import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityService } from '../src/modules/activity/activity.service.js';
import { CustomersService } from '../src/modules/customers/customers.service.js';
import { EnquiriesService } from '../src/modules/enquiries/enquiries.service.js';
import { FollowUpsService } from '../src/modules/follow-ups/followUps.service.js';

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL?.trim());

describe.skipIf(!hasTestDatabase)(
  'Stage 5 PostgreSQL Integration Tests: Follow-ups (requires TEST_DATABASE_URL)',
  () => {
    let testPrisma: PrismaClient;
    let customersService: CustomersService;
    let enquiriesService: EnquiriesService;
    let followUpsService: FollowUpsService;
    let activityService: ActivityService;

    beforeAll(async () => {
      testPrisma = new PrismaClient({
        datasources: { db: { url: process.env.TEST_DATABASE_URL } },
      });
      await testPrisma.$connect();
      customersService = new CustomersService(testPrisma);
      enquiriesService = new EnquiriesService(testPrisma);
      followUpsService = new FollowUpsService(testPrisma);
      activityService = new ActivityService(testPrisma);
    });

    afterAll(async () => {
      await testPrisma?.$disconnect();
    });

    it('synchronizes Enquiry.nextFollowUpAt across concurrent updates, moves between Enquiries, and atomic transactions in PostgreSQL', async () => {
      const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const bizA = await testPrisma.business.create({
        data: { name: `FollowUp Int A ${suffix}`, defaultCurrency: 'NGN' },
      });
      const bizB = await testPrisma.business.create({
        data: { name: `FollowUp Int B ${suffix}`, defaultCurrency: 'NGN' },
      });
      const userA = await testPrisma.user.create({
        data: {
          name: 'Owner Int A',
          email: `fu-owner-a-${suffix}@agency.ng`,
          passwordHash: 'not-used-in-service-test',
        },
      });

      try {
        const cust1 = await customersService.create(bizA.id, userA.id, {
          name: 'Tunde Bakare',
          phone: '+2348034128890',
        });
        const enq1 = await enquiriesService.create(bizA.id, userA.id, 'NGN', {
          customerId: cust1.id,
          title: 'Enquiry 1',
          source: 'Referral',
          status: 'NEW',
        });
        const enq2 = await enquiriesService.create(bizA.id, userA.id, 'NGN', {
          prospectName: 'Prospect Lead',
          title: 'Enquiry 2',
          source: 'Website',
          status: 'NEW',
        });

        const tEarlier = new Date('2026-11-22T09:00:00.000Z');
        const tLater = new Date('2026-11-25T09:00:00.000Z');

        const [fu1, fu2] = await Promise.all([
          followUpsService.create(bizA.id, userA.id, {
            enquiryId: enq1.id,
            dueAt: tLater,
            status: 'PENDING',
          }),
          followUpsService.create(bizA.id, userA.id, {
            enquiryId: enq1.id,
            dueAt: tEarlier,
            status: 'PENDING',
          }),
        ]);

        // Cross-workspace getById must fail with 404
        await expect(followUpsService.getById(bizB.id, fu1.id)).rejects.toMatchObject({
          statusCode: 404,
          code: 'FOLLOW_UP_NOT_FOUND',
        });

        const enq1AfterCreates = await enquiriesService.getById(bizA.id, enq1.id);
        expect(enq1AfterCreates.nextFollowUpAt?.toISOString()).toBe(tEarlier.toISOString());

        // Move earlier fu2 to prospect enq2 -> enq1 becomes tLater, enq2 becomes tEarlier
        const moved = await followUpsService.update(bizA.id, userA.id, fu2.id, {
          enquiryId: enq2.id,
        });
        expect(moved.customerId).toBeNull();

        const enq1AfterMove = await enquiriesService.getById(bizA.id, enq1.id);
        const enq2AfterMove = await enquiriesService.getById(bizA.id, enq2.id);
        expect(enq1AfterMove.nextFollowUpAt?.toISOString()).toBe(tLater.toISOString());
        expect(enq2AfterMove.nextFollowUpAt?.toISOString()).toBe(tEarlier.toISOString());

        // Complete fu1 on enq1 -> nextFollowUpAt becomes null
        await followUpsService.update(bizA.id, userA.id, fu1.id, {
          status: 'COMPLETED',
        });
        const enq1AfterComplete = await enquiriesService.getById(bizA.id, enq1.id);
        expect(enq1AfterComplete.nextFollowUpAt).toBeNull();

        const events = await activityService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          entityType: 'FOLLOW_UP',
          entityId: fu1.id,
          sortOrder: 'asc',
        });
        expect(events.items.map((e) => e.action)).toEqual([
          'FOLLOW_UP_CREATED',
          'FOLLOW_UP_COMPLETED',
        ]);
      } finally {
        await testPrisma.business.deleteMany({ where: { id: { in: [bizA.id, bizB.id] } } });
        await testPrisma.user.deleteMany({ where: { id: userA.id } });
      }
    });
  }
);
