import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL?.trim());

describe.skipIf(!hasTestDatabase)(
  'Milestone 2 PostgreSQL Integration Tests (requires TEST_DATABASE_URL)',
  () => {
    let testPrisma: PrismaClient;

    beforeAll(async () => {
      testPrisma = new PrismaClient({
        datasources: { db: { url: process.env.TEST_DATABASE_URL } },
      });
      await testPrisma.$connect();
    });

    afterAll(async () => {
      await testPrisma?.$disconnect();
    });

    it('verifies Session, EmailVerificationToken, and PasswordResetToken tables are reachable on TEST_DATABASE_URL', async () => {
      const sessionCount = await testPrisma.session.count();
      const verificationTokenCount = await testPrisma.emailVerificationToken.count();
      const passwordResetTokenCount = await testPrisma.passwordResetToken.count();
      expect(typeof sessionCount).toBe('number');
      expect(typeof verificationTokenCount).toBe('number');
      expect(typeof passwordResetTokenCount).toBe('number');
    });
  }
);
