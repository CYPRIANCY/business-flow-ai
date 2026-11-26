import {
  ActivityEntityType,
  type CurrencyCode,
  EnquiryStatus,
  Prisma,
  type PrismaClient,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/AppError.js';
import {
  type CurrencySummary,
  groupMonetaryTotalsByCurrency,
  resolveEnquiryCurrency,
  serializeMoneyDecimal,
} from '../../utils/monetary.js';
import {
  buildPaginationMeta,
  getPaginationParams,
  type PaginationMeta,
} from '../../utils/pagination.js';
import { validateSameWorkspaceLinks } from '../../utils/workspaceScope.js';
import { recordActivity } from '../activity/activity.service.js';
import { type CustomerDto, customerSelect } from '../customers/customers.service.js';
import {
  type ConvertEnquiryToCustomerInput,
  type CreateEnquiryInput,
  type EnquiryListQuery,
  isMeaningfulLostReason,
  type UpdateEnquiryInput,
} from './enquiries.validation.js';

export interface EnquiryCustomerSummaryDto {
  id: string;
  name: string;
  companyName: string | null;
  archivedAt: Date | null;
}

export interface EnquiryDto {
  id: string;
  businessId: string;
  customerId: string | null;
  customer: EnquiryCustomerSummaryDto | null;
  prospectName: string | null;
  prospectPhone: string | null;
  prospectEmail: string | null;
  prospectCompany: string | null;
  title: string;
  description: string | null;
  source: string;
  status: EnquiryStatus;
  estimatedValue: string | null;
  currency: CurrencyCode;
  receivedAt: Date;
  nextFollowUpAt: Date | null;
  lostReason: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface EnquiryListResult {
  items: EnquiryDto[];
  meta: PaginationMeta;
  currencyTotals: CurrencySummary[];
}

export interface ConvertEnquiryToCustomerResult {
  customer: CustomerDto;
  enquiry: EnquiryDto;
  linkedRecordsUpdated: {
    tasks: number;
    followUps: number;
  };
}

export const enquirySelect = {
  id: true,
  businessId: true,
  customerId: true,
  customer: {
    select: {
      id: true,
      name: true,
      companyName: true,
      archivedAt: true,
    },
  },
  prospectName: true,
  prospectPhone: true,
  prospectEmail: true,
  prospectCompany: true,
  title: true,
  description: true,
  source: true,
  status: true,
  estimatedValue: true,
  currency: true,
  receivedAt: true,
  nextFollowUpAt: true,
  lostReason: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.EnquirySelect;

type SelectedEnquiryRow = Prisma.EnquiryGetPayload<{ select: typeof enquirySelect }>;

function serializeEnquiry(row: SelectedEnquiryRow): EnquiryDto {
  return {
    id: row.id,
    businessId: row.businessId,
    customerId: row.customerId,
    customer: row.customer
      ? {
          id: row.customer.id,
          name: row.customer.name,
          companyName: row.customer.companyName,
          archivedAt: row.customer.archivedAt,
        }
      : null,
    prospectName: row.prospectName,
    prospectPhone: row.prospectPhone,
    prospectEmail: row.prospectEmail,
    prospectCompany: row.prospectCompany,
    title: row.title,
    description: row.description,
    source: row.source,
    status: row.status,
    estimatedValue: serializeMoneyDecimal(row.estimatedValue),
    currency: row.currency,
    receivedAt: row.receivedAt,
    nextFollowUpAt: row.nextFollowUpAt,
    lostReason: row.lostReason,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function buildEnquiryCreatedSummary(enquiry: EnquiryDto): string {
  if (enquiry.estimatedValue !== null) {
    return `Logged enquiry ${enquiry.title} (${enquiry.currency} ${enquiry.estimatedValue})`;
  }
  return `Logged enquiry ${enquiry.title}`;
}

async function assertAssignableCustomer(
  tx: Prisma.TransactionClient,
  businessId: string,
  customerId: string
): Promise<void> {
  await validateSameWorkspaceLinks(tx, businessId, { customerId });

  const customer = await tx.customer.findFirst({
    where: { id: customerId, businessId },
    select: { id: true, archivedAt: true },
  });

  if (!customer) {
    throw new AppError(
      'The selected customer does not exist in this workspace.',
      404,
      'CUSTOMER_NOT_FOUND'
    );
  }

  if (customer.archivedAt !== null) {
    throw new AppError(
      'Cannot link an enquiry to an archived customer.',
      400,
      'ARCHIVED_CUSTOMER_LINK'
    );
  }
}

export class EnquiriesService {
  constructor(private readonly db: PrismaClient = prisma) {}

  public async create(
    businessId: string,
    actorId: string,
    workspaceDefaultCurrency: CurrencyCode,
    input: CreateEnquiryInput
  ): Promise<EnquiryDto> {
    const resolvedCurrency = resolveEnquiryCurrency(
      input.currency,
      workspaceDefaultCurrency
    );

    return this.db.$transaction(async (tx) => {
      if (input.customerId) {
        await assertAssignableCustomer(tx, businessId, input.customerId);
      }

      const created = await tx.enquiry.create({
        data: {
          businessId,
          customerId: input.customerId ?? null,
          prospectName: input.prospectName ?? null,
          prospectPhone: input.prospectPhone ?? null,
          prospectEmail: input.prospectEmail ?? null,
          prospectCompany: input.prospectCompany ?? null,
          title: input.title,
          description: input.description ?? null,
          source: input.source,
          status: input.status,
          estimatedValue: input.estimatedValue ?? null,
          currency: resolvedCurrency,
          ...(input.receivedAt ? { receivedAt: input.receivedAt } : {}),
          lostReason: input.lostReason ?? null,
        },
        select: enquirySelect,
      });

      const dto = serializeEnquiry(created);

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.ENQUIRY,
        entityId: dto.id,
        action: 'ENQUIRY_CREATED',
        summary: buildEnquiryCreatedSummary(dto),
        metadata: {
          status: dto.status,
          source: dto.source,
          currency: dto.currency,
          ...(dto.estimatedValue !== null ? { estimatedValue: dto.estimatedValue } : {}),
          ...(dto.customerId ? { customerId: dto.customerId } : { isProspect: true }),
        },
      });

      return dto;
    });
  }

  public async list(
    businessId: string,
    query: EnquiryListQuery
  ): Promise<EnquiryListResult> {
    const { page, pageSize, skip, take } = getPaginationParams(query);

    const where: Prisma.EnquiryWhereInput = {
      businessId,
    };

    if (query.archived === true) {
      where.archivedAt = { not: null };
    } else if (query.includeArchived === true) {
      // Include both active and archived enquiries when explicitly requested.
    } else {
      where.archivedAt = null;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.source) {
      where.source = {
        equals: query.source,
        mode: 'insensitive',
      };
    }

    if (query.currency) {
      where.currency = query.currency;
    }

    if (query.customerId) {
      where.customerId = query.customerId;
    }

    if (query.from || query.to) {
      where.receivedAt = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
        { source: { contains: query.search, mode: 'insensitive' } },
        { prospectName: { contains: query.search, mode: 'insensitive' } },
        { prospectCompany: { contains: query.search, mode: 'insensitive' } },
        { customer: { name: { contains: query.search, mode: 'insensitive' } } },
        { customer: { companyName: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const orderBy: Prisma.EnquiryOrderByWithRelationInput[] = [
      { [query.sortBy]: query.sortOrder },
      { id: query.sortOrder },
    ];

    const [total, rows, matchingMonetaryRows] = await Promise.all([
      this.db.enquiry.count({ where }),
      this.db.enquiry.findMany({
        where,
        orderBy,
        skip,
        take,
        select: enquirySelect,
      }),
      this.db.enquiry.findMany({
        where,
        select: {
          currency: true,
          estimatedValue: true,
        },
      }),
    ]);

    return {
      items: rows.map(serializeEnquiry),
      meta: buildPaginationMeta(total, page, pageSize),
      currencyTotals: groupMonetaryTotalsByCurrency(matchingMonetaryRows),
    };
  }

  public async getById(businessId: string, enquiryId: string): Promise<EnquiryDto> {
    const enquiry = await this.db.enquiry.findFirst({
      where: {
        id: enquiryId,
        businessId,
      },
      select: enquirySelect,
    });

    if (!enquiry) {
      throw new AppError('Enquiry not found.', 404, 'ENQUIRY_NOT_FOUND');
    }

    return serializeEnquiry(enquiry);
  }

  public async update(
    businessId: string,
    actorId: string,
    enquiryId: string,
    input: UpdateEnquiryInput
  ): Promise<EnquiryDto> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.enquiry.findFirst({
        where: {
          id: enquiryId,
          businessId,
        },
        select: enquirySelect,
      });

      if (!existing) {
        throw new AppError('Enquiry not found.', 404, 'ENQUIRY_NOT_FOUND');
      }

      // Enforce customer-or-prospect invariant across partial updates
      const nextCustomerId =
        input.customerId !== undefined ? input.customerId : existing.customerId;
      const nextProspectName =
        input.prospectName !== undefined ? input.prospectName : existing.prospectName;

      if (!nextCustomerId && (!nextProspectName || nextProspectName.trim().length === 0)) {
        throw new AppError(
          'An enquiry must be linked to either a customerId or a non-empty prospectName.',
          400,
          'VALIDATION_ERROR',
          {
            customerId: ['Enquiry requires either a customerId or a non-empty prospectName.'],
          }
        );
      }

      // Only validate target customer if newly assigned or reassigned; allow unrelated
      // updates even if an already-linked customer was archived later.
      if (
        input.customerId !== undefined &&
        input.customerId !== null &&
        input.customerId !== existing.customerId
      ) {
        await assertAssignableCustomer(tx, businessId, input.customerId);
      }

      // Validate status & lostReason rules
      const nextStatus = input.status ?? existing.status;
      const nextLostReason =
        input.lostReason !== undefined ? input.lostReason : existing.lostReason;

      if (nextStatus === EnquiryStatus.LOST && !isMeaningfulLostReason(nextLostReason)) {
        throw new AppError(
          'A meaningful lost reason is required when an enquiry is LOST.',
          400,
          'VALIDATION_ERROR',
          {
            lostReason: [
              'A meaningful lost reason (at least 3 characters) is required when status is LOST.',
            ],
          }
        );
      }

      const updateData: Prisma.EnquiryUpdateManyMutationInput & {
        customerId?: string | null;
      } = {};
      const updatedFields: string[] = [];

      if (input.customerId !== undefined) {
        updateData.customerId = input.customerId;
        if (input.customerId !== existing.customerId) updatedFields.push('customerId');
      }
      if (input.prospectName !== undefined) {
        updateData.prospectName = input.prospectName;
        if (input.prospectName !== existing.prospectName) updatedFields.push('prospectName');
      }
      if (input.prospectPhone !== undefined) {
        updateData.prospectPhone = input.prospectPhone;
        if (input.prospectPhone !== existing.prospectPhone) updatedFields.push('prospectPhone');
      }
      if (input.prospectEmail !== undefined) {
        updateData.prospectEmail = input.prospectEmail;
        if (input.prospectEmail !== existing.prospectEmail) updatedFields.push('prospectEmail');
      }
      if (input.prospectCompany !== undefined) {
        updateData.prospectCompany = input.prospectCompany;
        if (input.prospectCompany !== existing.prospectCompany) {
          updatedFields.push('prospectCompany');
        }
      }
      if (input.title !== undefined) {
        updateData.title = input.title;
        if (input.title !== existing.title) updatedFields.push('title');
      }
      if (input.description !== undefined) {
        updateData.description = input.description;
        if (input.description !== existing.description) updatedFields.push('description');
      }
      if (input.source !== undefined) {
        updateData.source = input.source;
        if (input.source !== existing.source) updatedFields.push('source');
      }
      if (input.status !== undefined) {
        updateData.status = input.status;
        if (input.status !== existing.status) updatedFields.push('status');
      }
      if (input.estimatedValue !== undefined) {
        updateData.estimatedValue = input.estimatedValue;
        const prevSerialized = serializeMoneyDecimal(existing.estimatedValue);
        const nextSerialized = serializeMoneyDecimal(input.estimatedValue);
        if (prevSerialized !== nextSerialized) updatedFields.push('estimatedValue');
      }
      if (input.currency !== undefined) {
        updateData.currency = input.currency;
        if (input.currency !== existing.currency) updatedFields.push('currency');
      }
      if (input.receivedAt !== undefined) {
        updateData.receivedAt = input.receivedAt;
        if (input.receivedAt.getTime() !== existing.receivedAt.getTime()) {
          updatedFields.push('receivedAt');
        }
      }
      if (input.lostReason !== undefined) {
        updateData.lostReason = input.lostReason;
        if (input.lostReason !== existing.lostReason) updatedFields.push('lostReason');
      }

      const wasArchived = existing.archivedAt !== null;
      if (input.archived === true) {
        updateData.archivedAt = existing.archivedAt ?? new Date();
      } else if (input.archived === false) {
        updateData.archivedAt = null;
      }

      const updateResult = await tx.enquiry.updateMany({
        where: {
          id: enquiryId,
          businessId,
        },
        data: updateData,
      });

      if (updateResult.count === 0) {
        throw new AppError('Enquiry not found.', 404, 'ENQUIRY_NOT_FOUND');
      }

      const updatedRow = await tx.enquiry.findFirst({
        where: {
          id: enquiryId,
          businessId,
        },
        select: enquirySelect,
      });

      if (!updatedRow) {
        throw new AppError('Enquiry not found.', 404, 'ENQUIRY_NOT_FOUND');
      }

      const dto = serializeEnquiry(updatedRow);
      const willBeArchived = dto.archivedAt !== null;
      const statusChanged = existing.status !== dto.status;

      let action = 'ENQUIRY_UPDATED';
      let summary = statusChanged
        ? `Updated enquiry ${dto.title} (status: ${existing.status} -> ${dto.status})`
        : updatedFields.length > 0
          ? `Updated enquiry ${dto.title} (${updatedFields.join(', ')})`
          : `Updated enquiry ${dto.title}`;

      if (!wasArchived && willBeArchived) {
        action = 'ENQUIRY_ARCHIVED';
        summary = `Archived enquiry ${dto.title}`;
      } else if (wasArchived && !willBeArchived) {
        action = 'ENQUIRY_UNARCHIVED';
        summary = `Unarchived enquiry ${dto.title}`;
      }

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.ENQUIRY,
        entityId: dto.id,
        action,
        summary,
        metadata: {
          ...(updatedFields.length > 0 ? { updatedFields } : {}),
          ...(statusChanged ? { previousStatus: existing.status, newStatus: dto.status } : {}),
          ...(wasArchived !== willBeArchived ? { archived: willBeArchived } : {}),
        },
      });

      return dto;
    });
  }

  public async convertToCustomer(
    businessId: string,
    actorId: string,
    enquiryId: string,
    input: ConvertEnquiryToCustomerInput = {}
  ): Promise<ConvertEnquiryToCustomerResult> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "enquiries" WHERE "id" = ${enquiryId} AND "business_id" = ${businessId} FOR UPDATE`;

      const existing = await tx.enquiry.findFirst({
        where: {
          id: enquiryId,
          businessId,
        },
        select: enquirySelect,
      });

      if (!existing) {
        throw new AppError('Enquiry not found.', 404, 'ENQUIRY_NOT_FOUND');
      }

      if (existing.archivedAt !== null) {
        throw new AppError(
          'Archived enquiries must be restored before converting to a customer.',
          400,
          'ARCHIVED_ENQUIRY_CONVERSION'
        );
      }

      if (existing.customerId !== null) {
        throw new AppError(
          'This enquiry is already linked to an existing customer.',
          409,
          'ENQUIRY_ALREADY_LINKED'
        );
      }

      const resolvedName = (input.name ?? existing.prospectName ?? '').trim();
      const resolvedPhone = (input.phone ?? existing.prospectPhone ?? '').trim();
      const resolvedEmail =
        input.email !== undefined ? input.email : (existing.prospectEmail ?? null);
      const resolvedCompanyName =
        input.companyName !== undefined
          ? input.companyName
          : (existing.prospectCompany ?? null);
      const resolvedNotes = input.notes !== undefined ? input.notes : null;

      const fieldErrors: Record<string, string[]> = {};
      if (resolvedName.length < 2) {
        fieldErrors.name = ['Customer name must be at least 2 characters.'];
      } else if (resolvedName.length > 160) {
        fieldErrors.name = ['Customer name must be 160 characters or fewer.'];
      }

      if (resolvedPhone.length < 3) {
        fieldErrors.phone = [
          'Phone number must be at least 3 characters (provide a phone override or add prospectPhone first).',
        ];
      } else if (resolvedPhone.length > 40) {
        fieldErrors.phone = ['Phone number must be 40 characters or fewer.'];
      }

      if (Object.keys(fieldErrors).length > 0) {
        throw new AppError(
          'Valid customer name and phone number are required to convert this prospect enquiry.',
          400,
          'VALIDATION_ERROR',
          fieldErrors
        );
      }

      const previousProspect = {
        name: existing.prospectName,
        phone: existing.prospectPhone,
        email: existing.prospectEmail,
        company: existing.prospectCompany,
      };

      const createdCustomer = await tx.customer.create({
        data: {
          businessId,
          name: resolvedName,
          phone: resolvedPhone,
          email: resolvedEmail,
          companyName: resolvedCompanyName,
          notes: resolvedNotes,
        },
        select: customerSelect,
      });

      const enquiryUpdateResult = await tx.enquiry.updateMany({
        where: {
          id: enquiryId,
          businessId,
          customerId: null,
        },
        data: {
          customerId: createdCustomer.id,
          prospectName: null,
          prospectPhone: null,
          prospectEmail: null,
          prospectCompany: null,
        },
      });

      if (enquiryUpdateResult.count === 0) {
        throw new AppError(
          'This enquiry is already linked to an existing customer.',
          409,
          'ENQUIRY_ALREADY_LINKED'
        );
      }

      const taskUpdateResult = await tx.task.updateMany({
        where: {
          businessId,
          enquiryId,
          customerId: null,
        },
        data: {
          customerId: createdCustomer.id,
        },
      });

      const followUpUpdateResult = await tx.followUp.updateMany({
        where: {
          businessId,
          customerId: null,
          OR: [{ enquiryId }, { task: { is: { enquiryId, businessId } } }],
        },
        data: {
          customerId: createdCustomer.id,
        },
      });

      const updatedEnquiryRow = await tx.enquiry.findFirst({
        where: {
          id: enquiryId,
          businessId,
        },
        select: enquirySelect,
      });

      if (!updatedEnquiryRow) {
        throw new AppError('Enquiry not found.', 404, 'ENQUIRY_NOT_FOUND');
      }

      const dto = serializeEnquiry(updatedEnquiryRow);

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.CUSTOMER,
        entityId: createdCustomer.id,
        action: 'CUSTOMER_CREATED',
        summary: createdCustomer.companyName
          ? `Added customer ${createdCustomer.name} (${createdCustomer.companyName})`
          : `Added customer ${createdCustomer.name}`,
        metadata: {
          customerName: createdCustomer.name,
          ...(createdCustomer.companyName
            ? { companyName: createdCustomer.companyName }
            : {}),
          convertedFromEnquiryId: dto.id,
        },
      });

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.ENQUIRY,
        entityId: dto.id,
        action: 'ENQUIRY_CONVERTED_TO_CUSTOMER',
        summary: `Converted prospect enquiry ${dto.title} to customer ${createdCustomer.name}`,
        metadata: {
          customerId: createdCustomer.id,
          customerName: createdCustomer.name,
          linkedTasksUpdated: taskUpdateResult.count,
          linkedFollowUpsUpdated: followUpUpdateResult.count,
          previousProspect,
        },
      });

      return {
        customer: createdCustomer,
        enquiry: dto,
        linkedRecordsUpdated: {
          tasks: taskUpdateResult.count,
          followUps: followUpUpdateResult.count,
        },
      };
    });
  }
}

export const defaultEnquiriesService = new EnquiriesService();
