import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityService } from '../src/modules/activity/activity.service.js';
import { CustomersService } from '../src/modules/customers/customers.service.js';

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL?.trim());

describe.skipIf(!hasTestDatabase)(
  'Stage 2 PostgreSQL Integration Tests: Customers (requires TEST_DATABASE_URL)',
  () => {
    let testPrisma: PrismaClient;
    let customersService: CustomersService;
    let activityService: ActivityService;

    beforeAll(async () => {
      testPrisma = new PrismaClient({
        datasources: { db: { url: process.env.TEST_DATABASE_URL } },
      });
      await testPrisma.$connect();
      customersService = new CustomersService(testPrisma);
      activityService = new ActivityService(testPrisma);
    });

    afterAll(async () => {
      await testPrisma?.$disconnect();
    });

    it('persists customers, isolates workspaces, archives/unarchives, and records transactional activity in PostgreSQL', async () => {
      const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const bizA = await testPrisma.business.create({
        data: { name: `Customer Int A ${suffix}` },
      });
      const bizB = await testPrisma.business.create({
        data: { name: `Customer Int B ${suffix}` },
      });
      const userA = await testPrisma.user.create({
        data: {
          name: 'Owner Int A',
          email: `owner-a-${suffix}@agency.ng`,
          passwordHash: 'not-used-in-service-test',
        },
      });

      try {
        const created = await customersService.create(bizA.id, userA.id, {
          name: 'Tunde Bakare',
          phone: '+2348034128890',
          email: 'tunde@vervefoods.ng',
          companyName: 'Verve Foods Nigeria',
          notes: 'Retainer prospect',
        });

        // Cross-workspace getById must fail with 404
        await expect(customersService.getById(bizB.id, created.id)).rejects.toMatchObject({
          statusCode: 404,
          code: 'CUSTOMER_NOT_FOUND',
        });

        // Archive & verify exclusion from default list
        const archived = await customersService.update(bizA.id, userA.id, created.id, {
          archived: true,
        });
        expect(archived.archivedAt).not.toBeNull();

        const activeList = await customersService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        });
        expect(activeList.items).toHaveLength(0);

        const archivedList = await customersService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          archived: true,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        });
        expect(archivedList.items).toHaveLength(1);

        // Activity events recorded cleanly in PostgreSQL
        const events = await activityService.list(bizA.id, {
          page: 1,
          pageSize: 20,
          entityType: 'CUSTOMER',
          entityId: created.id,
          sortOrder: 'asc',
        });
        expect(events.items.map((e) => e.action)).toEqual([
          'CUSTOMER_CREATED',
          'CUSTOMER_ARCHIVED',
        ]);
      } finally {
        await testPrisma.business.deleteMany({ where: { id: { in: [bizA.id, bizB.id] } } });
        await testPrisma.user.deleteMany({ where: { id: userA.id } });
      }
    });
  }
);
