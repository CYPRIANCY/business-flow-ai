import 'dotenv/config';
import {
  ActivityEntityType,
  CurrencyCode,
  EnquiryStatus,
  FollowUpStatus,
  PrismaClient,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { normalizeEmail } from '../server/src/utils/normalization.js';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Refusing to seed demonstration data in production. Set ALLOW_DEMO_SEED=true only if intentional.'
    );
  }

  const demoEmail = normalizeEmail('ada@lagospulse.ng');
  const existingUser = await prisma.user.findUnique({ where: { email: demoEmail } });

  if (existingUser) {
    console.log('Seed skipped: demonstration workspace already exists.');
    return;
  }

  const passwordHash = await bcrypt.hash('DemoPass123!', 12);

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: 'Adaeze Okafor',
        email: demoEmail,
        passwordHash,
      },
    });

    const business = await tx.business.create({
      data: {
        name: 'Lagos Pulse Creative Agency (Demo)',
        defaultCurrency: CurrencyCode.NGN,
        timezone: 'Africa/Lagos',
      },
    });

    await tx.businessMember.create({
      data: {
        businessId: business.id,
        userId: user.id,
        role: 'OWNER',
      },
    });

    const customer1 = await tx.customer.create({
      data: {
        businessId: business.id,
        name: 'Tunde Bakare',
        phone: '+234 803 412 8890',
        email: normalizeEmail('tunde@vervefoods.ng'),
        companyName: 'Verve Foods Nigeria',
        notes: 'Prefers WhatsApp updates before 4 PM WAT.',
      },
    });

    const customer2 = await tx.customer.create({
      data: {
        businessId: business.id,
        name: 'Chidinma Nwosu',
        phone: '+234 809 551 2044',
        email: normalizeEmail('chidinma@novatech.com.ng'),
        companyName: 'NovaTech Advisory',
        notes: 'Retainer client for monthly LinkedIn & brand collateral.',
      },
    });

    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const enquiry1 = await tx.enquiry.create({
      data: {
        businessId: business.id,
        customerId: customer1.id,
        title: 'Q4 Social Media Management & Paid Ads Retainer',
        description:
          'Instagram + TikTok content calendar and Meta Ads management for 3 retail locations.',
        source: 'WhatsApp',
        status: EnquiryStatus.QUOTATION_SENT,
        estimatedValue: '850000.00',
        currency: business.defaultCurrency,
        receivedAt: yesterday,
        nextFollowUpAt: tomorrow,
      },
    });

    const task1 = await tx.task.create({
      data: {
        businessId: business.id,
        customerId: customer2.id,
        assigneeId: user.id,
        title: 'Finalize brand style guide PDF for NovaTech',
        description: 'Export print and social media templates and share link.',
        status: TaskStatus.IN_PROGRESS,
        priority: TaskPriority.HIGH,
        dueAt: tomorrow,
      },
    });

    await tx.followUp.create({
      data: {
        businessId: business.id,
        customerId: customer1.id,
        enquiryId: enquiry1.id,
        dueAt: tomorrow,
        status: FollowUpStatus.PENDING,
        notes: 'Check if Tunde reviewed the revised NGN 850,000 retainer proposal.',
      },
    });

    await tx.activityEvent.createMany({
      data: [
        {
          businessId: business.id,
          actorId: user.id,
          entityType: ActivityEntityType.BUSINESS,
          entityId: business.id,
          action: 'WORKSPACE_CREATED',
          summary: 'Created demonstration workspace Lagos Pulse Creative Agency (Demo)',
        },
        {
          businessId: business.id,
          actorId: user.id,
          entityType: ActivityEntityType.CUSTOMER,
          entityId: customer1.id,
          action: 'CUSTOMER_CREATED',
          summary: 'Added customer Tunde Bakare (Verve Foods Nigeria)',
        },
        {
          businessId: business.id,
          actorId: user.id,
          entityType: ActivityEntityType.ENQUIRY,
          entityId: enquiry1.id,
          action: 'ENQUIRY_CREATED',
          summary:
            'Logged enquiry Q4 Social Media Management & Paid Ads Retainer (NGN 850,000.00)',
        },
        {
          businessId: business.id,
          actorId: user.id,
          entityType: ActivityEntityType.TASK,
          entityId: task1.id,
          action: 'TASK_CREATED',
          summary: 'Created task Finalize brand style guide PDF for NovaTech',
        },
      ],
    });
  });

  console.log('Seeded BusinessFlow AI demonstration workspace successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
