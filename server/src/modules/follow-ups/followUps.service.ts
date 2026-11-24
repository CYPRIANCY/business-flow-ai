import {
  ActivityEntityType,
  FollowUpStatus,
  Prisma,
  type PrismaClient,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/AppError.js';
import {
  buildPaginationMeta,
  getPaginationParams,
  type PaginationMeta,
} from '../../utils/pagination.js';
import { validateSameWorkspaceLinks } from '../../utils/workspaceScope.js';
import { recordActivity } from '../activity/activity.service.js';
import type {
  CreateFollowUpInput,
  FollowUpListQuery,
  UpdateFollowUpInput,
} from './followUps.validation.js';

export interface FollowUpCustomerSummaryDto {
  id: string;
  name: string;
  companyName: string | null;
  archivedAt: Date | null;
}

export interface FollowUpEnquirySummaryDto {
  id: string;
  title: string;
  status: string;
  customerId: string | null;
  nextFollowUpAt: Date | null;
  archivedAt: Date | null;
}

export interface FollowUpTaskSummaryDto {
  id: string;
  title: string;
  status: string;
  priority: string;
  customerId: string | null;
  enquiryId: string | null;
  archivedAt: Date | null;
}

export interface FollowUpDto {
  id: string;
  businessId: string;
  customerId: string | null;
  enquiryId: string | null;
  taskId: string | null;
  customer: FollowUpCustomerSummaryDto | null;
  enquiry: FollowUpEnquirySummaryDto | null;
  task: FollowUpTaskSummaryDto | null;
  dueAt: Date;
  status: FollowUpStatus;
  notes: string | null;
  outcome: string | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FollowUpListResult {
  items: FollowUpDto[];
  meta: PaginationMeta;
}

export const followUpSelect = {
  id: true,
  businessId: true,
  customerId: true,
  enquiryId: true,
  taskId: true,
  customer: {
    select: {
      id: true,
      name: true,
      companyName: true,
      archivedAt: true,
    },
  },
  enquiry: {
    select: {
      id: true,
      title: true,
      status: true,
      customerId: true,
      nextFollowUpAt: true,
      archivedAt: true,
    },
  },
  task: {
    select: {
      id: true,
      title: true,
      status: true,
      priority: true,
      customerId: true,
      enquiryId: true,
      archivedAt: true,
    },
  },
  dueAt: true,
  status: true,
  notes: true,
  outcome: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.FollowUpSelect;

type SelectedFollowUpRow = Prisma.FollowUpGetPayload<{ select: typeof followUpSelect }>;

function serializeFollowUp(row: SelectedFollowUpRow): FollowUpDto {
  return {
    id: row.id,
    businessId: row.businessId,
    customerId: row.customerId,
    enquiryId: row.enquiryId,
    taskId: row.taskId,
    customer: row.customer
      ? {
          id: row.customer.id,
          name: row.customer.name,
          companyName: row.customer.companyName,
          archivedAt: row.customer.archivedAt,
        }
      : null,
    enquiry: row.enquiry
      ? {
          id: row.enquiry.id,
          title: row.enquiry.title,
          status: row.enquiry.status,
          customerId: row.enquiry.customerId,
          nextFollowUpAt: row.enquiry.nextFollowUpAt,
          archivedAt: row.enquiry.archivedAt,
        }
      : null,
    task: row.task
      ? {
          id: row.task.id,
          title: row.task.title,
          status: row.task.status,
          priority: row.task.priority,
          customerId: row.task.customerId,
          enquiryId: row.task.enquiryId,
          archivedAt: row.task.archivedAt,
        }
      : null,
    dueAt: row.dueAt,
    status: row.status,
    notes: row.notes,
    outcome: row.outcome,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function throwLinkMismatch(message: string): never {
  throw new AppError(message, 400, 'LINK_MISMATCH');
}

async function getWorkspaceCustomerOrThrow(
  tx: Prisma.TransactionClient,
  businessId: string,
  customerId: string,
  options: { requireUnarchived: boolean }
): Promise<{ id: string; archivedAt: Date | null }> {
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

  if (options.requireUnarchived && customer.archivedAt !== null) {
    throw new AppError(
      'Cannot link a follow-up to an archived customer.',
      400,
      'ARCHIVED_CUSTOMER_LINK'
    );
  }

  return customer;
}

async function getWorkspaceEnquiryOrThrow(
  tx: Prisma.TransactionClient,
  businessId: string,
  enquiryId: string,
  options: { requireUnarchived: boolean }
): Promise<{ id: string; customerId: string | null; archivedAt: Date | null }> {
  await validateSameWorkspaceLinks(tx, businessId, { enquiryId });

  const enquiry = await tx.enquiry.findFirst({
    where: { id: enquiryId, businessId },
    select: { id: true, customerId: true, archivedAt: true },
  });

  if (!enquiry) {
    throw new AppError(
      'The selected enquiry does not exist in this workspace.',
      404,
      'ENQUIRY_NOT_FOUND'
    );
  }

  if (options.requireUnarchived && enquiry.archivedAt !== null) {
    throw new AppError(
      'Cannot link a follow-up to an archived enquiry.',
      400,
      'ARCHIVED_ENQUIRY_LINK'
    );
  }

  return enquiry;
}

async function getWorkspaceTaskOrThrow(
  tx: Prisma.TransactionClient,
  businessId: string,
  taskId: string,
  options: { requireUnarchived: boolean }
): Promise<{
  id: string;
  customerId: string | null;
  enquiryId: string | null;
  archivedAt: Date | null;
}> {
  await validateSameWorkspaceLinks(tx, businessId, { taskId });

  const task = await tx.task.findFirst({
    where: { id: taskId, businessId },
    select: { id: true, customerId: true, enquiryId: true, archivedAt: true },
  });

  if (!task) {
    throw new AppError(
      'The selected task does not exist in this workspace.',
      404,
      'TASK_NOT_FOUND'
    );
  }

  if (options.requireUnarchived && task.archivedAt !== null) {
    throw new AppError(
      'Cannot link a follow-up to an archived task.',
      400,
      'ARCHIVED_TASK_LINK'
    );
  }

  return task;
}

async function lockEnquiriesForUpdate(
  tx: Prisma.TransactionClient,
  businessId: string,
  enquiryIds: ReadonlyArray<string>
): Promise<string[]> {
  const uniqueSortedIds = Array.from(new Set(enquiryIds)).sort();
  if (uniqueSortedIds.length === 0) {
    return [];
  }

  if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === 'function') {
    for (const enquiryId of uniqueSortedIds) {
      await tx.$queryRaw`SELECT "id" FROM "enquiries" WHERE "id" = ${enquiryId} AND "business_id" = ${businessId} FOR UPDATE`;
    }
  }

  return uniqueSortedIds;
}

async function syncEnquiriesNextFollowUpAt(
  tx: Prisma.TransactionClient,
  businessId: string,
  enquiryIds: ReadonlyArray<string>
): Promise<void> {
  const uniqueSortedIds = Array.from(new Set(enquiryIds)).sort();
  for (const enquiryId of uniqueSortedIds) {
    const earliestPending = await tx.followUp.findFirst({
      where: {
        businessId,
        enquiryId,
        status: FollowUpStatus.PENDING,
      },
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      select: { dueAt: true },
    });

    await tx.enquiry.updateMany({
      where: {
        id: enquiryId,
        businessId,
      },
      data: {
        nextFollowUpAt: earliestPending?.dueAt ?? null,
      },
    });
  }
}

function buildCreatedSummary(dto: FollowUpDto): string {
  if (dto.enquiry) {
    return `Scheduled follow-up for enquiry ${dto.enquiry.title}`;
  }
  if (dto.task) {
    return `Scheduled follow-up for task ${dto.task.title}`;
  }
  if (dto.customer) {
    return `Scheduled follow-up for customer ${dto.customer.name}`;
  }
  return 'Scheduled follow-up';
}

export class FollowUpsService {
  constructor(private readonly db: PrismaClient = prisma) {}

  public async create(
    businessId: string,
    actorId: string,
    input: CreateFollowUpInput
  ): Promise<FollowUpDto> {
    return this.db.$transaction(async (tx) => {
      const requestedTaskId = input.taskId ?? null;
      const requestedEnquiryId = input.enquiryId ?? null;
      const requestedCustomerId = input.customerId ?? null;

      const task = requestedTaskId
        ? await getWorkspaceTaskOrThrow(tx, businessId, requestedTaskId, {
            requireUnarchived: true,
          })
        : null;

      const enquiry = requestedEnquiryId
        ? await getWorkspaceEnquiryOrThrow(tx, businessId, requestedEnquiryId, {
            requireUnarchived: true,
          })
        : null;

      if (requestedCustomerId) {
        await getWorkspaceCustomerOrThrow(tx, businessId, requestedCustomerId, {
          requireUnarchived: true,
        });
      }

      let resolvedCustomerId: string | null = requestedCustomerId;
      const resolvedEnquiryId: string | null = requestedEnquiryId;
      const resolvedTaskId: string | null = requestedTaskId;

      if (enquiry) {
        if (requestedCustomerId) {
          if (enquiry.customerId === null) {
            throwLinkMismatch(
              'The selected enquiry is a prospect enquiry without a customer, so customerId must be null.'
            );
          }
          if (enquiry.customerId !== requestedCustomerId) {
            throwLinkMismatch(
              'The provided customerId does not match the customer linked to the selected enquiry.'
            );
          }
          resolvedCustomerId = requestedCustomerId;
        } else if (enquiry.customerId) {
          await getWorkspaceCustomerOrThrow(tx, businessId, enquiry.customerId, {
            requireUnarchived: true,
          });
          resolvedCustomerId = enquiry.customerId;
        } else {
          resolvedCustomerId = null;
        }
      }

      if (task) {
        if (resolvedEnquiryId !== null) {
          if (task.enquiryId !== null && resolvedEnquiryId !== task.enquiryId) {
            throwLinkMismatch(
              'The selected enquiryId does not match the enquiry linked to the selected task.'
            );
          }
          if (task.customerId !== null && enquiry && enquiry.customerId !== task.customerId) {
            throwLinkMismatch(
              'The selected enquiry does not match the customer linked to the selected task.'
            );
          }
        }

        if (resolvedCustomerId !== null) {
          if (task.customerId !== null && resolvedCustomerId !== task.customerId) {
            throwLinkMismatch(
              'The selected customerId does not match the customer linked to the selected task.'
            );
          }
          if (task.customerId === null && task.enquiryId !== null) {
            throwLinkMismatch(
              'The selected task is linked to a prospect enquiry without a customer, so customerId must be null.'
            );
          }
        }
      }

      if (!resolvedCustomerId && !resolvedEnquiryId && !resolvedTaskId) {
        throw new AppError(
          'A follow-up must be linked to at least one customerId, enquiryId, or taskId.',
          400,
          'VALIDATION_ERROR'
        );
      }

      const affectedEnquiryIds = resolvedEnquiryId ? [resolvedEnquiryId] : [];
      await lockEnquiriesForUpdate(tx, businessId, affectedEnquiryIds);

      const completedAt = input.status === FollowUpStatus.COMPLETED ? new Date() : null;

      const created = await tx.followUp.create({
        data: {
          businessId,
          customerId: resolvedCustomerId,
          enquiryId: resolvedEnquiryId,
          taskId: resolvedTaskId,
          dueAt: input.dueAt,
          status: input.status,
          notes: input.notes ?? null,
          outcome: input.outcome ?? null,
          completedAt,
        },
        select: { id: true },
      });

      if (affectedEnquiryIds.length > 0) {
        await syncEnquiriesNextFollowUpAt(tx, businessId, affectedEnquiryIds);
      }

      const hydrated = await tx.followUp.findFirst({
        where: { id: created.id, businessId },
        select: followUpSelect,
      });

      if (!hydrated) {
        throw new AppError('Follow-up not found.', 404, 'FOLLOW_UP_NOT_FOUND');
      }

      const dto = serializeFollowUp(hydrated);

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.FOLLOW_UP,
        entityId: dto.id,
        action: 'FOLLOW_UP_CREATED',
        summary: buildCreatedSummary(dto),
        metadata: {
          status: dto.status,
          dueAt: dto.dueAt.toISOString(),
          ...(dto.customerId ? { customerId: dto.customerId } : {}),
          ...(dto.enquiryId ? { enquiryId: dto.enquiryId } : {}),
          ...(dto.taskId ? { taskId: dto.taskId } : {}),
        },
      });

      return dto;
    });
  }

  public async list(
    businessId: string,
    query: FollowUpListQuery
  ): Promise<FollowUpListResult> {
    const { page, pageSize, skip, take } = getPaginationParams(query);

    const where: Prisma.FollowUpWhereInput = {
      businessId,
    };

    if (query.status) {
      where.status = query.status;
    }

    if (query.customerId) {
      where.customerId = query.customerId;
    }

    if (query.enquiryId) {
      where.enquiryId = query.enquiryId;
    }

    if (query.taskId) {
      where.taskId = query.taskId;
    }

    if (query.dueFrom || query.dueTo) {
      where.dueAt = {
        ...(query.dueFrom ? { gte: query.dueFrom } : {}),
        ...(query.dueTo ? { lte: query.dueTo } : {}),
      };
    }

    const andConditions: Prisma.FollowUpWhereInput[] = [];

    if (query.overdue === true) {
      const now = new Date();
      andConditions.push({ dueAt: { lt: now } });
      if (!query.status) {
        andConditions.push({ status: FollowUpStatus.PENDING });
      }
    } else if (query.overdue === false) {
      const now = new Date();
      andConditions.push({
        OR: [
          { dueAt: { gte: now } },
          { status: { in: [FollowUpStatus.COMPLETED, FollowUpStatus.CANCELLED] } },
        ],
      });
    }

    if (query.search) {
      andConditions.push({
        OR: [
          { notes: { contains: query.search, mode: 'insensitive' } },
          { outcome: { contains: query.search, mode: 'insensitive' } },
          { customer: { name: { contains: query.search, mode: 'insensitive' } } },
          { customer: { companyName: { contains: query.search, mode: 'insensitive' } } },
          { enquiry: { title: { contains: query.search, mode: 'insensitive' } } },
          { task: { title: { contains: query.search, mode: 'insensitive' } } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const orderBy: Prisma.FollowUpOrderByWithRelationInput[] = [
      { [query.sortBy]: query.sortOrder },
      { id: query.sortOrder },
    ];

    const [total, rows] = await Promise.all([
      this.db.followUp.count({ where }),
      this.db.followUp.findMany({
        where,
        orderBy,
        skip,
        take,
        select: followUpSelect,
      }),
    ]);

    return {
      items: rows.map(serializeFollowUp),
      meta: buildPaginationMeta(total, page, pageSize),
    };
  }

  public async getById(businessId: string, followUpId: string): Promise<FollowUpDto> {
    const row = await this.db.followUp.findFirst({
      where: {
        id: followUpId,
        businessId,
      },
      select: followUpSelect,
    });

    if (!row) {
      throw new AppError('Follow-up not found.', 404, 'FOLLOW_UP_NOT_FOUND');
    }

    return serializeFollowUp(row);
  }

  public async update(
    businessId: string,
    actorId: string,
    followUpId: string,
    input: UpdateFollowUpInput
  ): Promise<FollowUpDto> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.followUp.findFirst({
        where: {
          id: followUpId,
          businessId,
        },
        select: followUpSelect,
      });

      if (!existing) {
        throw new AppError('Follow-up not found.', 404, 'FOLLOW_UP_NOT_FOUND');
      }

      const providedCustomerId = input.customerId;
      const providedEnquiryId = input.enquiryId;
      const providedTaskId = input.taskId;

      const relationshipTouched =
        providedCustomerId !== undefined ||
        providedEnquiryId !== undefined ||
        providedTaskId !== undefined;

      let nextCustomerId = existing.customerId;
      let nextEnquiryId = existing.enquiryId;
      let nextTaskId = existing.taskId;

      if (relationshipTouched) {
        const enquiryChanged =
          providedEnquiryId !== undefined && providedEnquiryId !== existing.enquiryId;
        const taskChanged =
          providedTaskId !== undefined && providedTaskId !== existing.taskId;

        if (providedEnquiryId !== undefined) {
          nextEnquiryId = providedEnquiryId ?? null;
        }
        if (providedTaskId !== undefined) {
          nextTaskId = providedTaskId ?? null;
        }

        const nextTask = nextTaskId
          ? await getWorkspaceTaskOrThrow(tx, businessId, nextTaskId, {
              requireUnarchived: taskChanged,
            })
          : null;

        const nextEnquiry = nextEnquiryId
          ? await getWorkspaceEnquiryOrThrow(tx, businessId, nextEnquiryId, {
              requireUnarchived: enquiryChanged,
            })
          : null;

        if (providedCustomerId !== undefined) {
          nextCustomerId = providedCustomerId ?? null;
          if (nextCustomerId !== null && nextCustomerId !== existing.customerId) {
            await getWorkspaceCustomerOrThrow(tx, businessId, nextCustomerId, {
              requireUnarchived: true,
            });
          }

          if (nextEnquiry) {
            if (nextCustomerId !== null) {
              if (nextEnquiry.customerId === null) {
                throwLinkMismatch(
                  'The selected enquiry is a prospect enquiry without a customer, so customerId must be null.'
                );
              }
              if (nextEnquiry.customerId !== nextCustomerId) {
                throwLinkMismatch(
                  'The provided customerId does not match the customer linked to the selected enquiry.'
                );
              }
            } else if (nextEnquiry.customerId !== null) {
              throwLinkMismatch(
                'Cannot clear customerId while the follow-up remains linked to a customer-owned enquiry.'
              );
            }
          }
        } else if (enquiryChanged) {
          if (nextEnquiry) {
            if (nextEnquiry.customerId !== null) {
              if (nextEnquiry.customerId !== existing.customerId) {
                await getWorkspaceCustomerOrThrow(tx, businessId, nextEnquiry.customerId, {
                  requireUnarchived: true,
                });
              }
              nextCustomerId = nextEnquiry.customerId;
            } else {
              nextCustomerId = null;
            }
          }
        }

        if (nextTask) {
          if (nextEnquiryId !== null) {
            if (nextTask.enquiryId !== null && nextEnquiryId !== nextTask.enquiryId) {
              throwLinkMismatch(
                'The selected enquiryId does not match the enquiry linked to the selected task.'
              );
            }
            if (nextTask.customerId !== null && nextEnquiry && nextEnquiry.customerId !== nextTask.customerId) {
              throwLinkMismatch(
                'The selected enquiry does not match the customer linked to the selected task.'
              );
            }
          }

          if (nextCustomerId !== null) {
            if (nextTask.customerId !== null && nextCustomerId !== nextTask.customerId) {
              throwLinkMismatch(
                'The selected customerId does not match the customer linked to the selected task.'
              );
            }
            if (nextTask.customerId === null && nextTask.enquiryId !== null) {
              throwLinkMismatch(
                'The selected task is linked to a prospect enquiry without a customer, so customerId must be null.'
              );
            }
          }
        }

        if (!nextCustomerId && !nextEnquiryId && !nextTaskId) {
          throw new AppError(
            'A follow-up must remain linked to at least one customerId, enquiryId, or taskId.',
            400,
            'VALIDATION_ERROR'
          );
        }
      }

      const updateData: Prisma.FollowUpUpdateManyMutationInput & {
        customerId?: string | null;
        enquiryId?: string | null;
        taskId?: string | null;
      } = {};
      const updatedFields: string[] = [];

      if (nextCustomerId !== existing.customerId) {
        updateData.customerId = nextCustomerId;
        updatedFields.push('customerId');
      }
      if (nextEnquiryId !== existing.enquiryId) {
        updateData.enquiryId = nextEnquiryId;
        updatedFields.push('enquiryId');
      }
      if (nextTaskId !== existing.taskId) {
        updateData.taskId = nextTaskId;
        updatedFields.push('taskId');
      }
      if (input.dueAt !== undefined && input.dueAt.getTime() !== existing.dueAt.getTime()) {
        updateData.dueAt = input.dueAt;
        updatedFields.push('dueAt');
      }
      if (input.notes !== undefined && input.notes !== existing.notes) {
        updateData.notes = input.notes;
        updatedFields.push('notes');
      }
      if (input.outcome !== undefined && input.outcome !== existing.outcome) {
        updateData.outcome = input.outcome;
        updatedFields.push('outcome');
      }

      const nextStatus = input.status ?? existing.status;
      if (input.status !== undefined && input.status !== existing.status) {
        updateData.status = input.status;
        updatedFields.push('status');

        if (
          existing.status !== FollowUpStatus.COMPLETED &&
          nextStatus === FollowUpStatus.COMPLETED
        ) {
          updateData.completedAt = new Date();
        } else if (
          existing.status === FollowUpStatus.COMPLETED &&
          nextStatus !== FollowUpStatus.COMPLETED
        ) {
          updateData.completedAt = null;
        }
      }

      // Avoid no-op DB writes and duplicate activity records
      if (updatedFields.length === 0) {
        return serializeFollowUp(existing);
      }

      const affectedEnquiryIds = [existing.enquiryId, nextEnquiryId].filter(
        (id): id is string => Boolean(id)
      );
      await lockEnquiriesForUpdate(tx, businessId, affectedEnquiryIds);

      const updateResult = await tx.followUp.updateMany({
        where: {
          id: followUpId,
          businessId,
        },
        data: updateData,
      });

      if (updateResult.count === 0) {
        throw new AppError('Follow-up not found.', 404, 'FOLLOW_UP_NOT_FOUND');
      }

      if (affectedEnquiryIds.length > 0) {
        await syncEnquiriesNextFollowUpAt(tx, businessId, affectedEnquiryIds);
      }

      const updatedRow = await tx.followUp.findFirst({
        where: {
          id: followUpId,
          businessId,
        },
        select: followUpSelect,
      });

      if (!updatedRow) {
        throw new AppError('Follow-up not found.', 404, 'FOLLOW_UP_NOT_FOUND');
      }

      const dto = serializeFollowUp(updatedRow);
      const statusChanged = existing.status !== dto.status;

      let action = 'FOLLOW_UP_UPDATED';
      let summary = `Updated follow-up (${updatedFields.join(', ')})`;

      if (statusChanged && dto.status === FollowUpStatus.COMPLETED) {
        action = 'FOLLOW_UP_COMPLETED';
        summary = dto.enquiry
          ? `Completed follow-up for enquiry ${dto.enquiry.title}`
          : dto.task
            ? `Completed follow-up for task ${dto.task.title}`
            : dto.customer
              ? `Completed follow-up for customer ${dto.customer.name}`
              : 'Completed follow-up';
      } else if (statusChanged && dto.status === FollowUpStatus.CANCELLED) {
        action = 'FOLLOW_UP_CANCELLED';
        summary = dto.enquiry
          ? `Cancelled follow-up for enquiry ${dto.enquiry.title}`
          : dto.task
            ? `Cancelled follow-up for task ${dto.task.title}`
            : dto.customer
              ? `Cancelled follow-up for customer ${dto.customer.name}`
              : 'Cancelled follow-up';
      } else if (statusChanged) {
        summary = `Updated follow-up (status: ${existing.status} -> ${dto.status})`;
      }

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.FOLLOW_UP,
        entityId: dto.id,
        action,
        summary,
        metadata: {
          updatedFields,
          ...(statusChanged ? { previousStatus: existing.status, newStatus: dto.status } : {}),
          ...(dto.customerId ? { customerId: dto.customerId } : {}),
          ...(dto.enquiryId ? { enquiryId: dto.enquiryId } : {}),
          ...(dto.taskId ? { taskId: dto.taskId } : {}),
        },
      });

      return dto;
    });
  }
}

export const defaultFollowUpsService = new FollowUpsService();
