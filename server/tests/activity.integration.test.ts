import { ActivityEntityType, Prisma, PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityService, recordActivity } from '../src/modules/activity/activity.service.js';

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL?.trim());

describe.skipIf(!hasTestDatabase)(
  'Stage 1 PostgreSQL Integration Tests (requires TEST_DATABASE_URL)',
  () => {
    let testPrisma: PrismaClient;
    let activityService: ActivityService;

    beforeAll(async () => {
      testPrisma = new PrismaClient({
        datasources: { db: { url: process.env.TEST_DATABASE_URL } },
      });
      await testPrisma.$connect();
      activityService = new ActivityService(testPrisma);
    });

    afterAll(async () => {
      await testPrisma?.$disconnect();
    });

    it('persists ActivityEvent inside transactions, isolates workspaces, and rolls back on failure', async () => {
      const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const bizA = await testPrisma.business.create({
        data: { name: `Integration Agency A ${suffix}` },
      });
      const bizB = await testPrisma.business.create({
        data: { name: `Integration Agency B ${suffix}` },
      });

      try {
        // Atomic commit: customer + activity event
        const created = await testPrisma.$transaction(async (tx) => {
          const customer = await tx.customer.create({
            data: {
              businessId: bizA.id,
              name: 'Integration Customer',
              phone: '+2348000000000',
            },
          });
          const event = await recordActivity(tx, {
            businessId: bizA.id,
            actorId: null,
            entityType: ActivityEntityType.CUSTOMER,
            entityId: customer.id,
            action: 'CUSTOMER_CREATED',
            summary: 'Added customer Integration Customer',
          });
          return { customer, event };
        });

        const feedA = await activityService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          sortOrder: 'desc',
        });
        const feedB = await activityService.list(bizB.id, {
          page: 1,
          pageSize: 20,
          sortOrder: 'desc',
        });

        expect(feedA.items.some((e) => e.id === created.event.id)).toBe(true);
        expect(feedB.items).toHaveLength(0);

        // Atomic rollback: invalid action length causes customer creation to roll back
        await expect(
          testPrisma.$transaction(async (tx) => {
            await tx.customer.create({
              data: {
                businessId: bizA.id,
                name: 'Rolled Back Customer',
                phone: '+2348000000001',
              },
            });
            await recordActivity(tx, {
              businessId: bizA.id,
              actorId: null,
              entityType: ActivityEntityType.CUSTOMER,
              entityId: 'cust_fail',
              action: 'X'.repeat(90), // Exceeds MAX_ACTION_LENGTH / VarChar(80)
              summary: 'Should roll back',
            });
          })
        ).rejects.toThrow();

        const rolledBackCustomer = await testPrisma.customer.findFirst({
          where: { businessId: bizA.id, name: 'Rolled Back Customer' },
        });
        expect(rolledBackCustomer).toBeNull();

        // Real PostgreSQL CHECK constraint check on Enquiry.estimatedValue
        await expect(
          testPrisma.enquiry.create({
            data: {
              businessId: bizA.id,
              prospectName: 'Negative Test',
              title: 'Negative Value Enquiry',
              source: 'WhatsApp',
              estimatedValue: new Prisma.Decimal('-1.00'),
            },
          })
        ).rejects.toThrow();
      } finally {
        await testPrisma.business.deleteMany({ where: { id: { in: [bizA.id, bizB.id] } } });
      }
    });
  }
);
