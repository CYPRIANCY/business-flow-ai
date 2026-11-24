import { ActivityEntityType, Prisma, type PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/AppError.js';
import {
  buildPaginationMeta,
  getPaginationParams,
  type PaginationMeta,
} from '../../utils/pagination.js';
import { recordActivity } from '../activity/activity.service.js';
import type {
  CreateCustomerInput,
  CustomerListQuery,
  UpdateCustomerInput,
} from './customers.validation.js';

export interface CustomerDto {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email: string | null;
  companyName: string | null;
  notes: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerListResult {
  items: CustomerDto[];
  meta: PaginationMeta;
}

export const customerSelect = {
  id: true,
  businessId: true,
  name: true,
  phone: true,
  email: true,
  companyName: true,
  notes: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CustomerSelect;

function buildCustomerCreatedSummary(customer: {
  name: string;
  companyName: string | null;
}): string {
  return customer.companyName
    ? `Added customer ${customer.name} (${customer.companyName})`
    : `Added customer ${customer.name}`;
}

export class CustomersService {
  constructor(private readonly db: PrismaClient = prisma) {}

  public async create(
    businessId: string,
    actorId: string,
    input: CreateCustomerInput
  ): Promise<CustomerDto> {
    return this.db.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          businessId,
          name: input.name,
          phone: input.phone,
          email: input.email ?? null,
          companyName: input.companyName ?? null,
          notes: input.notes ?? null,
        },
        select: customerSelect,
      });

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.CUSTOMER,
        entityId: customer.id,
        action: 'CUSTOMER_CREATED',
        summary: buildCustomerCreatedSummary(customer),
        metadata: {
          customerName: customer.name,
          ...(customer.companyName ? { companyName: customer.companyName } : {}),
        },
      });

      return customer;
    });
  }

  public async list(
    businessId: string,
    query: CustomerListQuery
  ): Promise<CustomerListResult> {
    const { page, pageSize, skip, take } = getPaginationParams(query);

    const where: Prisma.CustomerWhereInput = {
      businessId,
    };

    if (query.archived === true) {
      where.archivedAt = { not: null };
    } else if (query.includeArchived === true) {
      // Include both active and archived records when explicitly requested.
    } else {
      where.archivedAt = null;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { companyName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const orderBy: Prisma.CustomerOrderByWithRelationInput[] = [
      { [query.sortBy]: query.sortOrder },
      { id: query.sortOrder },
    ];

    const [total, items] = await Promise.all([
      this.db.customer.count({ where }),
      this.db.customer.findMany({
        where,
        orderBy,
        skip,
        take,
        select: customerSelect,
      }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(total, page, pageSize),
    };
  }

  public async getById(businessId: string, customerId: string): Promise<CustomerDto> {
    const customer = await this.db.customer.findFirst({
      where: {
        id: customerId,
        businessId,
      },
      select: customerSelect,
    });

    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    }

    return customer;
  }

  public async update(
    businessId: string,
    actorId: string,
    customerId: string,
    input: UpdateCustomerInput
  ): Promise<CustomerDto> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.customer.findFirst({
        where: {
          id: customerId,
          businessId,
        },
        select: customerSelect,
      });

      if (!existing) {
        throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
      }

      const updateData: Prisma.CustomerUpdateManyMutationInput = {};
      const updatedFields: string[] = [];

      if (input.name !== undefined) {
        updateData.name = input.name;
        if (input.name !== existing.name) updatedFields.push('name');
      }
      if (input.phone !== undefined) {
        updateData.phone = input.phone;
        if (input.phone !== existing.phone) updatedFields.push('phone');
      }
      if (input.email !== undefined) {
        updateData.email = input.email;
        if (input.email !== existing.email) updatedFields.push('email');
      }
      if (input.companyName !== undefined) {
        updateData.companyName = input.companyName;
        if (input.companyName !== existing.companyName) updatedFields.push('companyName');
      }
      if (input.notes !== undefined) {
        updateData.notes = input.notes;
        if (input.notes !== existing.notes) updatedFields.push('notes');
      }

      const wasArchived = existing.archivedAt !== null;
      if (input.archived === true) {
        updateData.archivedAt = existing.archivedAt ?? new Date();
      } else if (input.archived === false) {
        updateData.archivedAt = null;
      }

      const updateResult = await tx.customer.updateMany({
        where: {
          id: customerId,
          businessId,
        },
        data: updateData,
      });

      if (updateResult.count === 0) {
        throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
      }

      const updated = await tx.customer.findFirst({
        where: {
          id: customerId,
          businessId,
        },
        select: customerSelect,
      });

      if (!updated) {
        throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
      }

      const willBeArchived = updated.archivedAt !== null;
      let action = 'CUSTOMER_UPDATED';
      let summary =
        updatedFields.length > 0
          ? `Updated customer ${updated.name} (${updatedFields.join(', ')})`
          : `Updated customer ${updated.name}`;

      if (!wasArchived && willBeArchived) {
        action = 'CUSTOMER_ARCHIVED';
        summary = `Archived customer ${updated.name}`;
      } else if (wasArchived && !willBeArchived) {
        action = 'CUSTOMER_UNARCHIVED';
        summary = `Unarchived customer ${updated.name}`;
      }

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.CUSTOMER,
        entityId: updated.id,
        action,
        summary,
        metadata: {
          ...(updatedFields.length > 0 ? { updatedFields } : {}),
          ...(wasArchived !== willBeArchived ? { archived: willBeArchived } : {}),
        },
      });

      return updated;
    });
  }
}

export const defaultCustomersService = new CustomersService();
