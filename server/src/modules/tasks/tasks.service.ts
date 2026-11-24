import {
  ActivityEntityType,
  Prisma,
  type PrismaClient,
  type TaskPriority,
  TaskStatus,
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
import type { CreateTaskInput, TaskListQuery, UpdateTaskInput } from './tasks.validation.js';

export interface TaskCustomerSummaryDto {
  id: string;
  name: string;
  companyName: string | null;
  archivedAt: Date | null;
}

export interface TaskEnquirySummaryDto {
  id: string;
  title: string;
  status: string;
  customerId: string | null;
  archivedAt: Date | null;
}

export interface TaskAssigneeSummaryDto {
  id: string;
  name: string;
  email: string;
}

export interface TaskDto {
  id: string;
  businessId: string;
  customerId: string | null;
  enquiryId: string | null;
  assigneeId: string | null;
  customer: TaskCustomerSummaryDto | null;
  enquiry: TaskEnquirySummaryDto | null;
  assignee: TaskAssigneeSummaryDto | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: Date | null;
  completedAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskListResult {
  items: TaskDto[];
  meta: PaginationMeta;
}

export const taskSelect = {
  id: true,
  businessId: true,
  customerId: true,
  enquiryId: true,
  assigneeId: true,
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
      archivedAt: true,
    },
  },
  assignee: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  title: true,
  description: true,
  status: true,
  priority: true,
  dueAt: true,
  completedAt: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TaskSelect;

type SelectedTaskRow = Prisma.TaskGetPayload<{ select: typeof taskSelect }>;

function serializeTask(row: SelectedTaskRow): TaskDto {
  return {
    id: row.id,
    businessId: row.businessId,
    customerId: row.customerId,
    enquiryId: row.enquiryId,
    assigneeId: row.assigneeId,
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
          archivedAt: row.enquiry.archivedAt,
        }
      : null,
    assignee: row.assignee
      ? {
          id: row.assignee.id,
          name: row.assignee.name,
          email: row.assignee.email,
        }
      : null,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueAt: row.dueAt,
    completedAt: row.completedAt,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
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
      'Cannot link a task to an archived customer.',
      400,
      'ARCHIVED_CUSTOMER_LINK'
    );
  }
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
      'Cannot link a task to an archived enquiry.',
      400,
      'ARCHIVED_ENQUIRY_LINK'
    );
  }

  return enquiry;
}

function throwLinkMismatch(message: string): never {
  throw new AppError(message, 400, 'LINK_MISMATCH');
}

function datesEqual(a: Date | null, b: Date | null): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return a.getTime() === b.getTime();
}

export class TasksService {
  constructor(private readonly db: PrismaClient = prisma) {}

  public async create(
    businessId: string,
    actorId: string,
    input: CreateTaskInput
  ): Promise<TaskDto> {
    return this.db.$transaction(async (tx) => {
      if (input.assigneeId) {
        await validateSameWorkspaceLinks(tx, businessId, { assigneeId: input.assigneeId });
      }

      let resolvedCustomerId: string | null = null;
      const resolvedEnquiryId: string | null = input.enquiryId ?? null;

      if (resolvedEnquiryId) {
        const enquiry = await getWorkspaceEnquiryOrThrow(tx, businessId, resolvedEnquiryId, {
          requireUnarchived: true,
        });

        if (input.customerId) {
          await assertAssignableCustomer(tx, businessId, input.customerId);
          if (enquiry.customerId === null) {
            throwLinkMismatch(
              'The selected enquiry is a prospect enquiry without a customer, so customerId must be null.'
            );
          }
          if (enquiry.customerId !== input.customerId) {
            throwLinkMismatch(
              'The provided customerId does not match the customer linked to the selected enquiry.'
            );
          }
          resolvedCustomerId = input.customerId;
        } else {
          // Inherit enquiry's customerId if linked; remains null for prospect enquiries.
          if (enquiry.customerId) {
            await assertAssignableCustomer(tx, businessId, enquiry.customerId);
            resolvedCustomerId = enquiry.customerId;
          } else {
            resolvedCustomerId = null;
          }
        }
      } else if (input.customerId) {
        await assertAssignableCustomer(tx, businessId, input.customerId);
        resolvedCustomerId = input.customerId;
      }

      const completedAt = input.status === TaskStatus.COMPLETED ? new Date() : null;

      const created = await tx.task.create({
        data: {
          businessId,
          customerId: resolvedCustomerId,
          enquiryId: resolvedEnquiryId,
          assigneeId: input.assigneeId ?? null,
          title: input.title,
          description: input.description ?? null,
          status: input.status,
          priority: input.priority,
          dueAt: input.dueAt ?? null,
          completedAt,
        },
        select: taskSelect,
      });

      const dto = serializeTask(created);

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.TASK,
        entityId: dto.id,
        action: 'TASK_CREATED',
        summary: `Created task ${dto.title}`,
        metadata: {
          status: dto.status,
          priority: dto.priority,
          ...(dto.customerId ? { customerId: dto.customerId } : {}),
          ...(dto.enquiryId ? { enquiryId: dto.enquiryId } : {}),
          ...(dto.assigneeId ? { assigneeId: dto.assigneeId } : {}),
        },
      });

      return dto;
    });
  }

  public async list(businessId: string, query: TaskListQuery): Promise<TaskListResult> {
    const { page, pageSize, skip, take } = getPaginationParams(query);

    const where: Prisma.TaskWhereInput = {
      businessId,
    };

    if (query.archived === true) {
      where.archivedAt = { not: null };
    } else if (query.includeArchived === true) {
      // Include both active and archived tasks when explicitly requested.
    } else {
      where.archivedAt = null;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.priority) {
      where.priority = query.priority;
    }

    if (query.customerId) {
      where.customerId = query.customerId;
    }

    if (query.enquiryId) {
      where.enquiryId = query.enquiryId;
    }

    if (query.assigneeId) {
      where.assigneeId = query.assigneeId;
    }

    const andConditions: Prisma.TaskWhereInput[] = [];

    if (query.dueFrom || query.dueTo) {
      where.dueAt = {
        ...(query.dueFrom ? { gte: query.dueFrom } : {}),
        ...(query.dueTo ? { lte: query.dueTo } : {}),
      };
    }

    if (query.overdue === true) {
      const now = new Date();
      andConditions.push({ dueAt: { lt: now } });
      if (!query.status) {
        andConditions.push({ status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] } });
      }
    } else if (query.overdue === false) {
      const now = new Date();
      andConditions.push({
        OR: [
          { dueAt: null },
          { dueAt: { gte: now } },
          { status: { in: [TaskStatus.COMPLETED, TaskStatus.CANCELLED] } },
        ],
      });
    }

    if (query.search) {
      andConditions.push({
        OR: [
          { title: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
          { customer: { name: { contains: query.search, mode: 'insensitive' } } },
          { customer: { companyName: { contains: query.search, mode: 'insensitive' } } },
          { enquiry: { title: { contains: query.search, mode: 'insensitive' } } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const orderBy: Prisma.TaskOrderByWithRelationInput[] = [
      { [query.sortBy]: query.sortOrder },
      { id: query.sortOrder },
    ];

    const [total, rows] = await Promise.all([
      this.db.task.count({ where }),
      this.db.task.findMany({
        where,
        orderBy,
        skip,
        take,
        select: taskSelect,
      }),
    ]);

    return {
      items: rows.map(serializeTask),
      meta: buildPaginationMeta(total, page, pageSize),
    };
  }

  public async getById(businessId: string, taskId: string): Promise<TaskDto> {
    const task = await this.db.task.findFirst({
      where: {
        id: taskId,
        businessId,
      },
      select: taskSelect,
    });

    if (!task) {
      throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
    }

    return serializeTask(task);
  }

  public async update(
    businessId: string,
    actorId: string,
    taskId: string,
    input: UpdateTaskInput
  ): Promise<TaskDto> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.task.findFirst({
        where: {
          id: taskId,
          businessId,
        },
        select: taskSelect,
      });

      if (!existing) {
        throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
      }

      // Assignee validation: only check membership when assigning a new/different non-null user
      if (
        input.assigneeId !== undefined &&
        input.assigneeId !== null &&
        input.assigneeId !== existing.assigneeId
      ) {
        await validateSameWorkspaceLinks(tx, businessId, { assigneeId: input.assigneeId });
      }

      // Parent relationship consistency, inheritance, and archived-parent protection
      let nextEnquiryId = existing.enquiryId;
      let nextCustomerId = existing.customerId;

      const providedEnquiryId = input.enquiryId;
      const providedCustomerId = input.customerId;
      const enquiryChanged =
        providedEnquiryId !== undefined && providedEnquiryId !== existing.enquiryId;
      const customerChanged =
        providedCustomerId !== undefined && providedCustomerId !== existing.customerId;

      if (providedEnquiryId !== undefined || providedCustomerId !== undefined) {
        if (providedEnquiryId !== undefined) {
          nextEnquiryId = providedEnquiryId ?? null;
        }

        if (nextEnquiryId !== null) {
          const enquiry = await getWorkspaceEnquiryOrThrow(tx, businessId, nextEnquiryId, {
            requireUnarchived: enquiryChanged,
          });

          if (providedCustomerId !== undefined) {
            if (providedCustomerId !== null) {
              if (providedCustomerId !== existing.customerId) {
                await assertAssignableCustomer(tx, businessId, providedCustomerId);
              }
              if (enquiry.customerId === null) {
                throwLinkMismatch(
                  'The selected enquiry is a prospect enquiry without a customer, so customerId must be null.'
                );
              }
              if (enquiry.customerId !== providedCustomerId) {
                throwLinkMismatch(
                  'The provided customerId does not match the customer linked to the selected enquiry.'
                );
              }
              nextCustomerId = providedCustomerId;
            } else {
              // Explicitly clearing customerId while keeping/setting a customer-owned enquiry is inconsistent
              if (enquiry.customerId !== null) {
                throwLinkMismatch(
                  'Cannot clear customerId while the task remains linked to a customer-owned enquiry.'
                );
              }
              nextCustomerId = null;
            }
          } else if (enquiryChanged) {
            // Enquiry changed without explicit customerId -> inherit the new enquiry's customerId (or null for prospect)
            if (enquiry.customerId !== null) {
              if (enquiry.customerId !== existing.customerId) {
                await assertAssignableCustomer(tx, businessId, enquiry.customerId);
              }
              nextCustomerId = enquiry.customerId;
            } else {
              nextCustomerId = null;
            }
          }
        } else if (providedCustomerId !== undefined) {
          if (providedCustomerId !== null) {
            if (customerChanged) {
              await assertAssignableCustomer(tx, businessId, providedCustomerId);
            }
            nextCustomerId = providedCustomerId;
          } else {
            nextCustomerId = null;
          }
        }
      }

      const updateData: Prisma.TaskUpdateManyMutationInput & {
        customerId?: string | null;
        enquiryId?: string | null;
        assigneeId?: string | null;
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

      if (input.assigneeId !== undefined && input.assigneeId !== existing.assigneeId) {
        updateData.assigneeId = input.assigneeId;
        updatedFields.push('assigneeId');
      }

      if (input.title !== undefined && input.title !== existing.title) {
        updateData.title = input.title;
        updatedFields.push('title');
      }

      if (input.description !== undefined && input.description !== existing.description) {
        updateData.description = input.description;
        updatedFields.push('description');
      }

      if (input.priority !== undefined && input.priority !== existing.priority) {
        updateData.priority = input.priority;
        updatedFields.push('priority');
      }

      if (input.dueAt !== undefined && !datesEqual(input.dueAt, existing.dueAt)) {
        updateData.dueAt = input.dueAt;
        updatedFields.push('dueAt');
      }

      const nextStatus = input.status ?? existing.status;
      if (input.status !== undefined && input.status !== existing.status) {
        updateData.status = input.status;
        updatedFields.push('status');

        if (
          existing.status !== TaskStatus.COMPLETED &&
          nextStatus === TaskStatus.COMPLETED
        ) {
          updateData.completedAt = new Date();
        } else if (
          existing.status === TaskStatus.COMPLETED &&
          nextStatus !== TaskStatus.COMPLETED
        ) {
          updateData.completedAt = null;
        }
      }

      const wasArchived = existing.archivedAt !== null;
      let archiveChanged = false;
      if (input.archived === true && !wasArchived) {
        updateData.archivedAt = new Date();
        archiveChanged = true;
      } else if (input.archived === false && wasArchived) {
        updateData.archivedAt = null;
        archiveChanged = true;
      }

      // Prevent no-op DB writes and duplicate activity events
      if (updatedFields.length === 0 && !archiveChanged) {
        return serializeTask(existing);
      }

      const updateResult = await tx.task.updateMany({
        where: {
          id: taskId,
          businessId,
        },
        data: updateData,
      });

      if (updateResult.count === 0) {
        throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
      }

      const updatedRow = await tx.task.findFirst({
        where: {
          id: taskId,
          businessId,
        },
        select: taskSelect,
      });

      if (!updatedRow) {
        throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
      }

      const dto = serializeTask(updatedRow);
      const willBeArchived = dto.archivedAt !== null;
      const statusChanged = existing.status !== dto.status;

      let action = 'TASK_UPDATED';
      let summary = statusChanged
        ? `Updated task ${dto.title} (status: ${existing.status} -> ${dto.status})`
        : `Updated task ${dto.title} (${updatedFields.join(', ')})`;

      if (!wasArchived && willBeArchived) {
        action = 'TASK_ARCHIVED';
        summary = `Archived task ${dto.title}`;
      } else if (wasArchived && !willBeArchived) {
        action = 'TASK_UNARCHIVED';
        summary = `Unarchived task ${dto.title}`;
      }

      await recordActivity(tx, {
        businessId,
        actorId,
        entityType: ActivityEntityType.TASK,
        entityId: dto.id,
        action,
        summary,
        metadata: {
          ...(updatedFields.length > 0 ? { updatedFields } : {}),
          ...(statusChanged ? { previousStatus: existing.status, newStatus: dto.status } : {}),
          ...(archiveChanged ? { archived: willBeArchived } : {}),
        },
      });

      return dto;
    });
  }
}

export const defaultTasksService = new TasksService();
