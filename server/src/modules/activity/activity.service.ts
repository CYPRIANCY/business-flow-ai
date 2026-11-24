import { ActivityEntityType, Prisma, type PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/AppError.js';
import {
  buildPaginationMeta,
  getPaginationParams,
  type PaginationMeta,
} from '../../utils/pagination.js';
import type { ActivityListQuery } from './activity.validation.js';

export interface RecordActivityInput {
  businessId: string;
  actorId?: string | null;
  entityType: ActivityEntityType;
  entityId: string;
  action: string;
  summary: string;
  metadata?: Prisma.InputJsonValue | null;
}

export interface ActivityEventDto {
  id: string;
  businessId: string;
  actorId: string | null;
  entityType: ActivityEntityType;
  entityId: string;
  action: string;
  summary: string;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
  actor: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface ActivityListResult {
  items: ActivityEventDto[];
  meta: PaginationMeta;
}

export const activityEventSelect = {
  id: true,
  businessId: true,
  actorId: true,
  entityType: true,
  entityId: true,
  action: true,
  summary: true,
  metadata: true,
  createdAt: true,
  actor: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} satisfies Prisma.ActivityEventSelect;

export type ActivityWriterClient = Pick<Prisma.TransactionClient, 'activityEvent'>;

export type ActivityReadClient = Pick<PrismaClient, 'activityEvent'>;

const MAX_ENTITY_ID_LENGTH = 64;
const MAX_ACTION_LENGTH = 80;
const MAX_SUMMARY_LENGTH = 280;

function truncateText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  if (maxLength <= 3) {
    return trimmed.slice(0, maxLength);
  }
  return `${trimmed.slice(0, maxLength - 3)}...`;
}

/**
 * Records an immutable ActivityEvent inside the caller's Prisma transaction.
 * Any validation or database failure throws so the enclosing transaction rolls back atomically.
 */
export async function recordActivity(
  tx: ActivityWriterClient,
  input: RecordActivityInput
): Promise<ActivityEventDto> {
  const businessId = input.businessId.trim();
  const entityId = input.entityId.trim();
  const action = input.action.trim();
  const summary = truncateText(input.summary, MAX_SUMMARY_LENGTH);

  if (!businessId || !entityId || !action || !summary) {
    throw new AppError(
      'Activity event requires businessId, entityId, action, and summary.',
      500,
      'INVALID_ACTIVITY_EVENT'
    );
  }

  if (entityId.length > MAX_ENTITY_ID_LENGTH || action.length > MAX_ACTION_LENGTH) {
    throw new AppError(
      'Activity event entityId or action exceeds column limits.',
      500,
      'INVALID_ACTIVITY_EVENT'
    );
  }

  return tx.activityEvent.create({
    data: {
      businessId,
      actorId: input.actorId ?? null,
      entityType: input.entityType,
      entityId,
      action,
      summary,
      ...(input.metadata !== undefined && input.metadata !== null
        ? { metadata: input.metadata }
        : {}),
    },
    select: activityEventSelect,
  });
}

export class ActivityService {
  constructor(private readonly db: ActivityReadClient = prisma) {}

  public async record(
    tx: ActivityWriterClient,
    input: RecordActivityInput
  ): Promise<ActivityEventDto> {
    return recordActivity(tx, input);
  }

  public async list(
    businessId: string,
    query: ActivityListQuery
  ): Promise<ActivityListResult> {
    const { page, pageSize, skip, take } = getPaginationParams(query);

    const where: Prisma.ActivityEventWhereInput = {
      businessId,
    };

    if (query.entityType) {
      where.entityType = query.entityType;
    }

    if (query.entityId) {
      where.entityId = query.entityId;
    }

    if (query.action) {
      where.action = {
        equals: query.action,
        mode: 'insensitive',
      };
    }

    if (query.actorId) {
      where.actorId = query.actorId;
    }

    if (query.search) {
      where.summary = {
        contains: query.search,
        mode: 'insensitive',
      };
    }

    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: query.from } : {}),
        ...(query.to ? { lte: query.to } : {}),
      };
    }

    const [total, items] = await Promise.all([
      this.db.activityEvent.count({ where }),
      this.db.activityEvent.findMany({
        where,
        orderBy: [{ createdAt: query.sortOrder }, { id: query.sortOrder }],
        skip,
        take,
        select: activityEventSelect,
      }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(total, page, pageSize),
    };
  }
}

export const defaultActivityService = new ActivityService();
