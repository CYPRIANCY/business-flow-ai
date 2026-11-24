import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityService } from '../src/modules/activity/activity.service.js';
import { CustomersService } from '../src/modules/customers/customers.service.js';
import { EnquiriesService } from '../src/modules/enquiries/enquiries.service.js';

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL?.trim());

describe.skipIf(!hasTestDatabase)(
  'Stage 3 PostgreSQL Integration Tests: Enquiries (requires TEST_DATABASE_URL)',
  () => {
    let testPrisma: PrismaClient;
    let customersService: CustomersService;
    let enquiriesService: EnquiriesService;
    let activityService: ActivityService;

    beforeAll(async () => {
      testPrisma = new PrismaClient({
        datasources: { db: { url: process.env.TEST_DATABASE_URL } },
      });
      await testPrisma.$connect();
      customersService = new CustomersService(testPrisma);
      enquiriesService = new EnquiriesService(testPrisma);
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
  }
);
