import type {
  ActivityEntityType,
  BusinessRole,
  CurrencyCode,
  EnquiryStatus,
  FollowUpStatus,
  TaskPriority,
  TaskStatus,
  WelcomeEmailStatus,
} from '@prisma/client';
import { Prisma } from '@prisma/client';

export interface MockUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  emailVerifiedAt: Date | null;
  welcomeEmailStatus: WelcomeEmailStatus;
  welcomeEmailClaimedAt: Date | null;
  welcomeEmailSentAt: Date | null;
  welcomeEmailMessageId: string | null;
  welcomeEmailLastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockBusiness {
  id: string;
  name: string;
  defaultCurrency: CurrencyCode;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockBusinessMember {
  id: string;
  businessId: string;
  userId: string;
  role: BusinessRole;
  createdAt: Date;
}

export interface MockSession {
  id: string;
  userId: string;
  businessId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  lastSeenAt: Date | null;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
}

export interface MockVerificationToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface MockPasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface MockActivityEvent {
  id: string;
  businessId: string;
  actorId: string | null;
  entityType: ActivityEntityType;
  entityId: string;
  action: string;
  summary: string;
  metadata: unknown | null;
  createdAt: Date;
}

export interface MockCustomer {
  id: string;
  businessId: string;
  name: string;
  phone?: string;
  email?: string | null;
  companyName?: string | null;
  notes?: string | null;
  archivedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MockEnquiry {
  id: string;
  businessId: string;
  customerId?: string | null;
  prospectName?: string | null;
  prospectPhone?: string | null;
  prospectEmail?: string | null;
  prospectCompany?: string | null;
  title: string;
  description?: string | null;
  source?: string;
  status?: EnquiryStatus;
  estimatedValue?: string | null;
  currency?: CurrencyCode;
  receivedAt?: Date;
  nextFollowUpAt?: Date | null;
  lostReason?: string | null;
  archivedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MockTask {
  id: string;
  businessId: string;
  customerId?: string | null;
  enquiryId?: string | null;
  assigneeId?: string | null;
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueAt?: Date | null;
  completedAt?: Date | null;
  archivedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MockFollowUp {
  id: string;
  businessId: string;
  customerId?: string | null;
  enquiryId?: string | null;
  taskId?: string | null;
  dueAt?: Date;
  status?: FollowUpStatus;
  notes?: string | null;
  outcome?: string | null;
  completedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

function cloneState<T>(obj: T): T {
  return structuredClone(obj);
}

function normalizeMockDecimalString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Prisma.Decimal) return value.toFixed(2);
  return new Prisma.Decimal(value as string | number).toFixed(2);
}

export function createMockAuthDatabase() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const state = {
    users: [] as MockUser[],
    businesses: [] as MockBusiness[],
    businessMembers: [] as MockBusinessMember[],
    sessions: [] as MockSession[],
    verificationTokens: [] as MockVerificationToken[],
    passwordResetTokens: [] as MockPasswordResetToken[],
    activities: [] as MockActivityEvent[],
    customers: [] as MockCustomer[],
    enquiries: [] as MockEnquiry[],
    tasks: [] as MockTask[],
    followUps: [] as MockFollowUp[],
    failNextTokenCreate: false,
    failNextPasswordResetTokenCreate: false,
    failNextUserUpdate: false,
    failNextSessionUpdateMany: false,
    failNextActivityCreate: false,
    nextCustomerError: null as Error | null,
    nextEnquiryError: null as Error | null,
    nextTaskError: null as Error | null,
    nextFollowUpError: null as Error | null,
  };

  const lockQueues = new Map<string, Promise<void>>();

  async function acquireLock(key: string): Promise<() => void> {
    const previous = lockQueues.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => current);
    lockQueues.set(key, tail);
    await previous;
    return () => {
      release();
      if (lockQueues.get(key) === tail) {
        lockQueues.delete(key);
      }
    };
  }

  interface MockTxContext {
    heldReleases: Array<() => void>;
    snapshot: typeof state;
  }

  function buildClient(store: typeof state, txContext?: MockTxContext) {
    const db = {
      user: {
        findUnique: async ({ where, select }: any) => {
          const user = store.users.find((u) =>
            where.id ? u.id === where.id : u.email === where.email
          );
          if (!user) return null;
          if (!select) return { ...user };
          const result: Record<string, unknown> = {};
          for (const key of Object.keys(select)) {
            if (key === 'memberships' && select.memberships) {
              const memberships = store.businessMembers
                .filter((m) => m.userId === user.id)
                .map((m) => ({
                  role: m.role,
                  businessId: m.businessId,
                  business: store.businesses.find((b) => b.id === m.businessId)!,
                }));
              result.memberships = memberships;
            } else if (select[key]) {
              result[key] = (user as any)[key];
            }
          }
          return result;
        },
        create: async ({ data }: any) => {
          const duplicate = store.users.find(
            (u) => u.email.toLowerCase() === String(data.email).toLowerCase()
          );
          if (duplicate) {
            throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
              code: 'P2002',
              clientVersion: '6.19.3',
            });
          }
          const now = new Date();
          const user: MockUser = {
            id: nextId('usr'),
            name: data.name,
            email: data.email,
            passwordHash: data.passwordHash,
            emailVerifiedAt: data.emailVerifiedAt ?? null,
            welcomeEmailStatus: data.welcomeEmailStatus ?? 'NOT_SENT',
            welcomeEmailClaimedAt: data.welcomeEmailClaimedAt ?? null,
            welcomeEmailSentAt: data.welcomeEmailSentAt ?? null,
            welcomeEmailMessageId: data.welcomeEmailMessageId ?? null,
            welcomeEmailLastError: data.welcomeEmailLastError ?? null,
            createdAt: now,
            updatedAt: now,
          };
          store.users.push(user);
          return { ...user };
        },
        update: async ({ where, data }: any) => {
          if (store.failNextUserUpdate) {
            store.failNextUserUpdate = false;
            throw new Error('Simulated user update failure');
          }
          const user = store.users.find((u) => u.id === where.id);
          if (!user) throw new Error('User not found');
          Object.assign(user, data, { updatedAt: new Date() });
          return { ...user };
        },
        updateMany: async ({ where, data }: any) => {
          let count = 0;
          for (const u of store.users) {
            if (where.id && u.id !== where.id) continue;
            if (where.emailVerifiedAt === null && u.emailVerifiedAt !== null) continue;
            if (where.emailVerifiedAt?.not === null && u.emailVerifiedAt === null) continue;
            if (where.welcomeEmailSentAt === null && u.welcomeEmailSentAt !== null) continue;
            if (where.OR) {
              const matchesOr = where.OR.some((cond: any) => {
                if (cond.welcomeEmailStatus?.in) {
                  return cond.welcomeEmailStatus.in.includes(u.welcomeEmailStatus);
                }
                if (cond.welcomeEmailStatus === 'SENDING' && cond.welcomeEmailClaimedAt?.lt) {
                  return (
                    u.welcomeEmailStatus === 'SENDING' &&
                    u.welcomeEmailClaimedAt !== null &&
                    u.welcomeEmailClaimedAt < cond.welcomeEmailClaimedAt.lt
                  );
                }
                if (cond.welcomeEmailStatus === 'SENDING' && cond.welcomeEmailClaimedAt === null) {
                  return u.welcomeEmailStatus === 'SENDING' && u.welcomeEmailClaimedAt === null;
                }
                return false;
              });
              if (!matchesOr) continue;
            }
            Object.assign(u, data, { updatedAt: new Date() });
            count += 1;
          }
          return { count };
        },
      },
      business: {
        create: async ({ data }: any) => {
          const now = new Date();
          const business: MockBusiness = {
            id: nextId('biz'),
            name: data.name,
            defaultCurrency: data.defaultCurrency ?? 'NGN',
            timezone: data.timezone ?? 'Africa/Lagos',
            createdAt: now,
            updatedAt: now,
          };
          store.businesses.push(business);
          return { ...business };
        },
      },
      businessMember: {
        create: async ({ data }: any) => {
          const member: MockBusinessMember = {
            id: nextId('mem'),
            businessId: data.businessId,
            userId: data.userId,
            role: data.role ?? 'OWNER',
            createdAt: new Date(),
          };
          store.businessMembers.push(member);
          return { ...member };
        },
        findFirst: async ({ where }: any) => {
          const member = store.businessMembers.find(
            (m) => m.userId === where.userId && m.businessId === where.businessId
          );
          return member ? { id: member.id } : null;
        },
        findUnique: async ({ where }: any) => {
          const key = where.businessId_userId;
          const member = store.businessMembers.find(
            (m) => m.businessId === key.businessId && m.userId === key.userId
          );
          if (!member) return null;
          const business = store.businesses.find((b) => b.id === member.businessId)!;
          return {
            role: member.role,
            business: { ...business },
          };
        },
      },
      activityEvent: {
        create: async ({ data }: any) => {
          if (store.failNextActivityCreate) {
            store.failNextActivityCreate = false;
            throw new Error('Simulated activity write failure');
          }
          const event: MockActivityEvent = {
            id: nextId('act'),
            businessId: data.businessId,
            actorId: data.actorId ?? null,
            entityType: data.entityType,
            entityId: data.entityId,
            action: data.action,
            summary: data.summary,
            metadata: data.metadata ?? null,
            createdAt: data.createdAt ?? new Date(),
          };
          store.activities.push(event);
          const actor = event.actorId
            ? store.users.find((u) => u.id === event.actorId) ?? null
            : null;
          return {
            ...event,
            actor: actor ? { id: actor.id, name: actor.name, email: actor.email } : null,
          };
        },
        count: async ({ where }: any = {}) => {
          return store.activities.filter((a) => matchesActivityWhere(a, where)).length;
        },
        findMany: async ({ where, orderBy, skip = 0, take }: any = {}) => {
          let results = store.activities.filter((a) => matchesActivityWhere(a, where));
          const orderList = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
          if (orderList.length > 0) {
            results = [...results].sort((a, b) => {
              for (const clause of orderList) {
                if (clause.createdAt) {
                  const diff = a.createdAt.getTime() - b.createdAt.getTime();
                  if (diff !== 0) return clause.createdAt === 'asc' ? diff : -diff;
                }
                if (clause.id) {
                  const cmp = a.id.localeCompare(b.id);
                  if (cmp !== 0) return clause.id === 'asc' ? cmp : -cmp;
                }
              }
              return 0;
            });
          }
          const sliced =
            typeof take === 'number' ? results.slice(skip, skip + take) : results.slice(skip);
          return sliced.map((event) => {
            const actor = event.actorId
              ? store.users.find((u) => u.id === event.actorId) ?? null
              : null;
            return {
              ...event,
              actor: actor ? { id: actor.id, name: actor.name, email: actor.email } : null,
            };
          });
        },
      },
      emailVerificationToken: {
        findUnique: async ({ where }: any) => {
          const tok = store.verificationTokens.find((t) => t.tokenHash === where.tokenHash);
          return tok ? { ...tok } : null;
        },
        findFirst: async ({ where }: any) => {
          const tok = store.verificationTokens.find((t) => {
            if (where.userId && t.userId !== where.userId) return false;
            if (where.usedAt === null && t.usedAt !== null) return false;
            if (where.revokedAt === null && t.revokedAt !== null) return false;
            if (where.createdAt?.gt && !(t.createdAt > where.createdAt.gt)) return false;
            return true;
          });
          return tok ? { id: tok.id } : null;
        },
        create: async ({ data }: any) => {
          if (store.failNextTokenCreate) {
            store.failNextTokenCreate = false;
            throw new Error('Simulated DB failure');
          }
          const tok: MockVerificationToken = {
            id: nextId('vtok'),
            userId: data.userId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            usedAt: null,
            revokedAt: null,
            createdAt: data.createdAt ?? new Date(),
          };
          store.verificationTokens.push(tok);
          return { ...tok };
        },
        updateMany: async ({ where, data }: any) => {
          let count = 0;
          for (const t of store.verificationTokens) {
            if (where.id && typeof where.id === 'string' && t.id !== where.id) continue;
            if (where.id?.not && t.id === where.id.not) continue;
            if (where.userId && t.userId !== where.userId) continue;
            if (where.usedAt === null && t.usedAt !== null) continue;
            if (where.revokedAt === null && t.revokedAt !== null) continue;
            if (where.expiresAt?.gt && !(t.expiresAt > where.expiresAt.gt)) continue;
            Object.assign(t, data);
            count += 1;
          }
          return { count };
        },
      },
      passwordResetToken: {
        findUnique: async ({ where }: any) => {
          const tok = store.passwordResetTokens.find((t) => t.tokenHash === where.tokenHash);
          return tok ? { ...tok } : null;
        },
        findFirst: async ({ where }: any) => {
          const tok = store.passwordResetTokens.find((t) => {
            if (where.userId && t.userId !== where.userId) return false;
            if (where.usedAt === null && t.usedAt !== null) return false;
            if (where.revokedAt === null && t.revokedAt !== null) return false;
            if (where.createdAt?.gt && !(t.createdAt > where.createdAt.gt)) return false;
            return true;
          });
          return tok ? { id: tok.id } : null;
        },
        create: async ({ data }: any) => {
          if (store.failNextPasswordResetTokenCreate) {
            store.failNextPasswordResetTokenCreate = false;
            throw new Error('Simulated password reset token DB failure');
          }
          const tok: MockPasswordResetToken = {
            id: nextId('prtok'),
            userId: data.userId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            usedAt: null,
            revokedAt: null,
            createdAt: data.createdAt ?? new Date(),
          };
          store.passwordResetTokens.push(tok);
          return { ...tok };
        },
        updateMany: async ({ where, data }: any) => {
          let count = 0;
          for (const t of store.passwordResetTokens) {
            if (where.id && typeof where.id === 'string' && t.id !== where.id) continue;
            if (where.id?.not && t.id === where.id.not) continue;
            if (where.userId && t.userId !== where.userId) continue;
            if (where.usedAt === null && t.usedAt !== null) continue;
            if (where.revokedAt === null && t.revokedAt !== null) continue;
            if (where.expiresAt?.gt && !(t.expiresAt > where.expiresAt.gt)) continue;
            Object.assign(t, data);
            count += 1;
          }
          return { count };
        },
      },
      session: {
        create: async ({ data }: any) => {
          const session: MockSession = {
            id: nextId('ses'),
            userId: data.userId,
            businessId: data.businessId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            revokedAt: null,
            lastSeenAt: data.lastSeenAt ?? null,
            userAgent: data.userAgent ?? null,
            ipAddress: data.ipAddress ?? null,
            createdAt: new Date(),
          };
          store.sessions.push(session);
          return { ...session };
        },
        findUnique: async ({ where }: any) => {
          const session = store.sessions.find((s) => s.tokenHash === where.tokenHash);
          if (!session) return null;
          const user = store.users.find((u) => u.id === session.userId)!;
          return {
            ...session,
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              emailVerifiedAt: user.emailVerifiedAt,
              welcomeEmailStatus: user.welcomeEmailStatus,
              createdAt: user.createdAt,
            },
          };
        },
        updateMany: async ({ where, data }: any) => {
          if (store.failNextSessionUpdateMany) {
            store.failNextSessionUpdateMany = false;
            throw new Error('Simulated session revocation failure');
          }
          let count = 0;
          for (const s of store.sessions) {
            if (where.id && s.id !== where.id) continue;
            if (where.userId && s.userId !== where.userId) continue;
            if (where.businessId && s.businessId !== where.businessId) continue;
            if (where.tokenHash && s.tokenHash !== where.tokenHash) continue;
            if (where.revokedAt === null && s.revokedAt !== null) continue;
            Object.assign(s, data);
            count += 1;
          }
          return { count };
        },
      },
      customer: {
        findFirst: async ({ where, select }: any) => {
          const rec = store.customers.find((c) => matchesCustomerWhere(c, where));
          return rec ? projectCustomer(rec, select) : null;
        },
        count: async ({ where }: any = {}) => {
          return store.customers.filter((c) => matchesCustomerWhere(c, where)).length;
        },
        findMany: async ({ where, orderBy, skip = 0, take, select }: any = {}) => {
          let results = store.customers.filter((c) => matchesCustomerWhere(c, where));
          const orderList = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
          if (orderList.length > 0) {
            results = [...results].sort((a, b) => {
              for (const clause of orderList) {
                if (clause.createdAt) {
                  const diff =
                    (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
                  if (diff !== 0) return clause.createdAt === 'asc' ? diff : -diff;
                }
                if (clause.updatedAt) {
                  const diff =
                    (a.updatedAt?.getTime() ?? 0) - (b.updatedAt?.getTime() ?? 0);
                  if (diff !== 0) return clause.updatedAt === 'asc' ? diff : -diff;
                }
                if (clause.name) {
                  const cmp = a.name.localeCompare(b.name);
                  if (cmp !== 0) return clause.name === 'asc' ? cmp : -cmp;
                }
                if (clause.id) {
                  const cmp = a.id.localeCompare(b.id);
                  if (cmp !== 0) return clause.id === 'asc' ? cmp : -cmp;
                }
              }
              return 0;
            });
          }
          const sliced =
            typeof take === 'number' ? results.slice(skip, skip + take) : results.slice(skip);
          return sliced.map((rec) => projectCustomer(rec, select));
        },
        create: async ({ data, select }: any) => {
          if (store.nextCustomerError) {
            const err = store.nextCustomerError;
            store.nextCustomerError = null;
            throw err;
          }
          const now = new Date();
          const rec: MockCustomer = {
            id: nextId('cust'),
            businessId: data.businessId,
            name: data.name,
            phone: data.phone ?? '',
            email: data.email ?? null,
            companyName: data.companyName ?? null,
            notes: data.notes ?? null,
            archivedAt: data.archivedAt ?? null,
            createdAt: data.createdAt ?? now,
            updatedAt: data.updatedAt ?? now,
          };
          store.customers.push(rec);
          return projectCustomer(rec, select);
        },
        updateMany: async ({ where, data }: any) => {
          if (store.nextCustomerError) {
            const err = store.nextCustomerError;
            store.nextCustomerError = null;
            throw err;
          }
          let count = 0;
          const now = new Date();
          for (const rec of store.customers) {
            if (!matchesCustomerWhere(rec, where)) continue;
            Object.assign(rec, data, { updatedAt: now });
            count += 1;
          }
          return { count };
        },
      },
      enquiry: {
        findFirst: async ({ where, select }: any) => {
          const rec = store.enquiries.find((e) => matchesEnquiryWhere(e, where));
          return rec ? projectEnquiry(rec, select) : null;
        },
        count: async ({ where }: any = {}) => {
          return store.enquiries.filter((e) => matchesEnquiryWhere(e, where)).length;
        },
        findMany: async ({ where, orderBy, skip = 0, take, select }: any = {}) => {
          let results = store.enquiries.filter((e) => matchesEnquiryWhere(e, where));
          const orderList = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
          if (orderList.length > 0) {
            results = [...results].sort((a, b) => {
              for (const clause of orderList) {
                if (clause.receivedAt) {
                  const diff =
                    (a.receivedAt?.getTime() ?? 0) - (b.receivedAt?.getTime() ?? 0);
                  if (diff !== 0) return clause.receivedAt === 'asc' ? diff : -diff;
                }
                if (clause.createdAt) {
                  const diff =
                    (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
                  if (diff !== 0) return clause.createdAt === 'asc' ? diff : -diff;
                }
                if (clause.updatedAt) {
                  const diff =
                    (a.updatedAt?.getTime() ?? 0) - (b.updatedAt?.getTime() ?? 0);
                  if (diff !== 0) return clause.updatedAt === 'asc' ? diff : -diff;
                }
                if (clause.estimatedValue) {
                  const aVal = a.estimatedValue ?? null;
                  const bVal = b.estimatedValue ?? null;
                  if (aVal === null && bVal !== null) {
                    return clause.estimatedValue === 'asc' ? 1 : -1;
                  }
                  if (aVal !== null && bVal === null) {
                    return clause.estimatedValue === 'asc' ? -1 : 1;
                  }
                  if (aVal !== null && bVal !== null) {
                    const cmp = new Prisma.Decimal(aVal).comparedTo(new Prisma.Decimal(bVal));
                    if (cmp !== 0) return clause.estimatedValue === 'asc' ? cmp : -cmp;
                  }
                }
                if (clause.title) {
                  const cmp = a.title.localeCompare(b.title);
                  if (cmp !== 0) return clause.title === 'asc' ? cmp : -cmp;
                }
                if (clause.status) {
                  const cmp = (a.status ?? 'NEW').localeCompare(b.status ?? 'NEW');
                  if (cmp !== 0) return clause.status === 'asc' ? cmp : -cmp;
                }
                if (clause.id) {
                  const cmp = a.id.localeCompare(b.id);
                  if (cmp !== 0) return clause.id === 'asc' ? cmp : -cmp;
                }
              }
              return 0;
            });
          }
          const sliced =
            typeof take === 'number' ? results.slice(skip, skip + take) : results.slice(skip);
          return sliced.map((rec) => projectEnquiry(rec, select));
        },
        create: async ({ data, select }: any) => {
          if (store.nextEnquiryError) {
            const err = store.nextEnquiryError;
            store.nextEnquiryError = null;
            throw err;
          }
          const now = new Date();
          const rec: MockEnquiry = {
            id: nextId('enq'),
            businessId: data.businessId,
            customerId: data.customerId ?? null,
            prospectName: data.prospectName ?? null,
            prospectPhone: data.prospectPhone ?? null,
            prospectEmail: data.prospectEmail ?? null,
            prospectCompany: data.prospectCompany ?? null,
            title: data.title,
            description: data.description ?? null,
            source: data.source,
            status: data.status ?? 'NEW',
            estimatedValue: normalizeMockDecimalString(data.estimatedValue),
            currency: data.currency ?? 'NGN',
            receivedAt: data.receivedAt ?? now,
            nextFollowUpAt: data.nextFollowUpAt ?? null,
            lostReason: data.lostReason ?? null,
            archivedAt: data.archivedAt ?? null,
            createdAt: data.createdAt ?? now,
            updatedAt: data.updatedAt ?? now,
          };
          store.enquiries.push(rec);
          return projectEnquiry(rec, select);
        },
        updateMany: async ({ where, data }: any) => {
          if (store.nextEnquiryError) {
            const err = store.nextEnquiryError;
            store.nextEnquiryError = null;
            throw err;
          }
          let count = 0;
          const now = new Date();
          for (const rec of store.enquiries) {
            if (!matchesEnquiryWhere(rec, where)) continue;
            const patchedData = { ...data };
            if ('estimatedValue' in patchedData) {
              patchedData.estimatedValue = normalizeMockDecimalString(
                patchedData.estimatedValue
              );
            }
            Object.assign(rec, patchedData, { updatedAt: now });
            count += 1;
          }
          return { count };
        },
      },
      task: {
        findFirst: async ({ where, select }: any) => {
          const rec = store.tasks.find((t) => matchesTaskWhere(t, where));
          return rec ? projectTask(rec, select) : null;
        },
        count: async ({ where }: any = {}) => {
          return store.tasks.filter((t) => matchesTaskWhere(t, where)).length;
        },
        findMany: async ({ where, orderBy, skip = 0, take, select }: any = {}) => {
          let results = store.tasks.filter((t) => matchesTaskWhere(t, where));
          const orderList = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
          if (orderList.length > 0) {
            const priorityOrder: Record<string, number> = {
              LOW: 0,
              MEDIUM: 1,
              HIGH: 2,
              URGENT: 3,
            };
            const statusOrder: Record<string, number> = {
              OPEN: 0,
              IN_PROGRESS: 1,
              COMPLETED: 2,
              CANCELLED: 3,
            };
            results = [...results].sort((a, b) => {
              for (const clause of orderList) {
                if (clause.dueAt) {
                  const aTime = a.dueAt ? a.dueAt.getTime() : null;
                  const bTime = b.dueAt ? b.dueAt.getTime() : null;
                  if (aTime === null && bTime !== null) {
                    return clause.dueAt === 'asc' ? 1 : -1;
                  }
                  if (aTime !== null && bTime === null) {
                    return clause.dueAt === 'asc' ? -1 : 1;
                  }
                  if (aTime !== null && bTime !== null && aTime !== bTime) {
                    return clause.dueAt === 'asc' ? aTime - bTime : bTime - aTime;
                  }
                }
                if (clause.createdAt) {
                  const diff =
                    (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
                  if (diff !== 0) return clause.createdAt === 'asc' ? diff : -diff;
                }
                if (clause.updatedAt) {
                  const diff =
                    (a.updatedAt?.getTime() ?? 0) - (b.updatedAt?.getTime() ?? 0);
                  if (diff !== 0) return clause.updatedAt === 'asc' ? diff : -diff;
                }
                if (clause.priority) {
                  const diff =
                    (priorityOrder[a.priority ?? 'MEDIUM'] ?? 0) -
                    (priorityOrder[b.priority ?? 'MEDIUM'] ?? 0);
                  if (diff !== 0) return clause.priority === 'asc' ? diff : -diff;
                }
                if (clause.status) {
                  const diff =
                    (statusOrder[a.status ?? 'OPEN'] ?? 0) -
                    (statusOrder[b.status ?? 'OPEN'] ?? 0);
                  if (diff !== 0) return clause.status === 'asc' ? diff : -diff;
                }
                if (clause.title) {
                  const cmp = a.title.localeCompare(b.title);
                  if (cmp !== 0) return clause.title === 'asc' ? cmp : -cmp;
                }
                if (clause.id) {
                  const cmp = a.id.localeCompare(b.id);
                  if (cmp !== 0) return clause.id === 'asc' ? cmp : -cmp;
                }
              }
              return 0;
            });
          }
          const sliced =
            typeof take === 'number' ? results.slice(skip, skip + take) : results.slice(skip);
          return sliced.map((rec) => projectTask(rec, select));
        },
        create: async ({ data, select }: any) => {
          if (store.nextTaskError) {
            const err = store.nextTaskError;
            store.nextTaskError = null;
            throw err;
          }
          const now = new Date();
          const rec: MockTask = {
            id: nextId('tsk'),
            businessId: data.businessId,
            customerId: data.customerId ?? null,
            enquiryId: data.enquiryId ?? null,
            assigneeId: data.assigneeId ?? null,
            title: data.title,
            description: data.description ?? null,
            status: data.status ?? 'OPEN',
            priority: data.priority ?? 'MEDIUM',
            dueAt: data.dueAt ?? null,
            completedAt: data.completedAt ?? null,
            archivedAt: data.archivedAt ?? null,
            createdAt: data.createdAt ?? now,
            updatedAt: data.updatedAt ?? now,
          };
          store.tasks.push(rec);
          return projectTask(rec, select);
        },
        updateMany: async ({ where, data }: any) => {
          if (store.nextTaskError) {
            const err = store.nextTaskError;
            store.nextTaskError = null;
            throw err;
          }
          let count = 0;
          const now = new Date();
          for (const rec of store.tasks) {
            if (!matchesTaskWhere(rec, where)) continue;
            Object.assign(rec, data, { updatedAt: now });
            count += 1;
          }
          return { count };
        },
      },
      followUp: {
        findFirst: async ({ where, orderBy, select }: any) => {
          let results = store.followUps.filter((f) => matchesFollowUpWhere(f, where));
          if (orderBy) {
            results = sortFollowUps(results, orderBy);
          }
          const rec = results[0];
          return rec ? projectFollowUp(rec, select) : null;
        },
        count: async ({ where }: any = {}) => {
          return store.followUps.filter((f) => matchesFollowUpWhere(f, where)).length;
        },
        findMany: async ({ where, orderBy, skip = 0, take, select }: any = {}) => {
          let results = store.followUps.filter((f) => matchesFollowUpWhere(f, where));
          if (orderBy) {
            results = sortFollowUps(results, orderBy);
          }
          const sliced =
            typeof take === 'number' ? results.slice(skip, skip + take) : results.slice(skip);
          return sliced.map((rec) => projectFollowUp(rec, select));
        },
        create: async ({ data, select }: any) => {
          if (store.nextFollowUpError) {
            const err = store.nextFollowUpError;
            store.nextFollowUpError = null;
            throw err;
          }
          const now = new Date();
          const rec: MockFollowUp = {
            id: nextId('fu'),
            businessId: data.businessId,
            customerId: data.customerId ?? null,
            enquiryId: data.enquiryId ?? null,
            taskId: data.taskId ?? null,
            dueAt: data.dueAt,
            status: data.status ?? 'PENDING',
            notes: data.notes ?? null,
            outcome: data.outcome ?? null,
            completedAt: data.completedAt ?? null,
            createdAt: data.createdAt ?? now,
            updatedAt: data.updatedAt ?? now,
          };
          store.followUps.push(rec);
          return projectFollowUp(rec, select);
        },
        updateMany: async ({ where, data }: any) => {
          if (store.nextFollowUpError) {
            const err = store.nextFollowUpError;
            store.nextFollowUpError = null;
            throw err;
          }
          let count = 0;
          const now = new Date();
          for (const rec of store.followUps) {
            if (!matchesFollowUpWhere(rec, where)) continue;
            Object.assign(rec, data, { updatedAt: now });
            count += 1;
          }
          return { count };
        },
      },
      $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
        if (txContext && typeof values[0] === 'string') {
          const sql = strings.join(' ');
          const prefix = sql.includes('"enquiries"') ? 'enquiry' : 'user';
          const release = await acquireLock(`${prefix}:${values[0]}`);
          txContext.heldReleases.push(release);
          // Refresh rollback snapshot after acquiring the row lock to match READ COMMITTED semantics
          txContext.snapshot = cloneState(store);
        }
        return [];
      },
      $transaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
        const txContext: MockTxContext = {
          heldReleases: [],
          snapshot: cloneState(store),
        };
        try {
          return await fn(buildClient(store, txContext));
        } catch (err) {
          store.users = txContext.snapshot.users;
          store.businesses = txContext.snapshot.businesses;
          store.businessMembers = txContext.snapshot.businessMembers;
          store.sessions = txContext.snapshot.sessions;
          store.verificationTokens = txContext.snapshot.verificationTokens;
          store.passwordResetTokens = txContext.snapshot.passwordResetTokens;
          store.activities = txContext.snapshot.activities;
          store.customers = txContext.snapshot.customers;
          store.enquiries = txContext.snapshot.enquiries;
          store.tasks = txContext.snapshot.tasks;
          store.followUps = txContext.snapshot.followUps;
          throw err;
        } finally {
          for (const release of txContext.heldReleases) {
            release();
          }
        }
      },
    };
    return db;
  }

  function matchesActivityWhere(a: MockActivityEvent, where: any): boolean {
    if (!where) return true;
    if (where.businessId && a.businessId !== where.businessId) return false;
    if (where.entityType && a.entityType !== where.entityType) return false;
    if (where.entityId && a.entityId !== where.entityId) return false;
    if (where.actorId && a.actorId !== where.actorId) return false;
    if (where.action) {
      if (typeof where.action === 'string' && a.action !== where.action) return false;
      if (where.action.equals) {
        const eq = String(where.action.equals);
        if (where.action.mode === 'insensitive') {
          if (a.action.toLowerCase() !== eq.toLowerCase()) return false;
        } else if (a.action !== eq) {
          return false;
        }
      }
    }
    if (where.summary?.contains) {
      const needle = String(where.summary.contains);
      const hay =
        where.summary.mode === 'insensitive' ? a.summary.toLowerCase() : a.summary;
      const target = where.summary.mode === 'insensitive' ? needle.toLowerCase() : needle;
      if (!hay.includes(target)) return false;
    }
    if (where.createdAt) {
      if (where.createdAt.gte && a.createdAt < where.createdAt.gte) return false;
      if (where.createdAt.lte && a.createdAt > where.createdAt.lte) return false;
    }
    return true;
  }

  function matchesCustomerWhere(c: MockCustomer, where: any): boolean {
    if (!where) return true;
    if (where.id && c.id !== where.id) return false;
    if (where.businessId && c.businessId !== where.businessId) return false;
    const archivedAt = c.archivedAt ?? null;
    if (where.archivedAt === null && archivedAt !== null) return false;
    if (where.archivedAt?.not === null && archivedAt === null) return false;
    if (Array.isArray(where.OR)) {
      const matched = where.OR.some((clause: any) => {
        for (const field of ['name', 'phone', 'email', 'companyName'] as const) {
          const cond = clause[field];
          if (!cond?.contains) continue;
          const rawVal = c[field];
          if (typeof rawVal !== 'string') continue;
          const needle = String(cond.contains);
          if (
            cond.mode === 'insensitive'
              ? rawVal.toLowerCase().includes(needle.toLowerCase())
              : rawVal.includes(needle)
          ) {
            return true;
          }
        }
        return false;
      });
      if (!matched) return false;
    }
    return true;
  }

  function projectCustomer(rec: MockCustomer, select?: Record<string, boolean>) {
    const normalized = {
      id: rec.id,
      businessId: rec.businessId,
      name: rec.name,
      phone: rec.phone ?? '',
      email: rec.email ?? null,
      companyName: rec.companyName ?? null,
      notes: rec.notes ?? null,
      archivedAt: rec.archivedAt ?? null,
      createdAt: rec.createdAt ?? new Date(),
      updatedAt: rec.updatedAt ?? new Date(),
    };
    if (!select) return normalized;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(select)) {
      if (select[key]) {
        out[key] = (normalized as Record<string, unknown>)[key];
      }
    }
    return out;
  }

  function matchesStringCondition(
    rawVal: string | null | undefined,
    cond: { contains?: string; equals?: string; mode?: string }
  ): boolean {
    if (typeof rawVal !== 'string') return false;
    const isInsensitive = cond.mode === 'insensitive';
    if (typeof cond.equals === 'string') {
      return isInsensitive
        ? rawVal.toLowerCase() === cond.equals.toLowerCase()
        : rawVal === cond.equals;
    }
    if (typeof cond.contains === 'string') {
      return isInsensitive
        ? rawVal.toLowerCase().includes(cond.contains.toLowerCase())
        : rawVal.includes(cond.contains);
    }
    return false;
  }

  function matchesEnquiryWhere(e: MockEnquiry, where: any): boolean {
    if (!where) return true;
    if (where.id && e.id !== where.id) return false;
    if (where.businessId && e.businessId !== where.businessId) return false;
    const archivedAt = e.archivedAt ?? null;
    if (where.archivedAt === null && archivedAt !== null) return false;
    if (where.archivedAt?.not === null && archivedAt === null) return false;
    if (where.status && e.status !== where.status) return false;
    if (where.currency && e.currency !== where.currency) return false;
    if ('customerId' in where && where.customerId !== undefined) {
      if (where.customerId === null) {
        if ((e.customerId ?? null) !== null) return false;
      } else if (e.customerId !== where.customerId) {
        return false;
      }
    }
    if (where.source) {
      if (typeof where.source === 'string') {
        if (e.source !== where.source) return false;
      } else if (!matchesStringCondition(e.source, where.source)) {
        return false;
      }
    }
    if (where.receivedAt) {
      const recTime = e.receivedAt?.getTime() ?? 0;
      if (where.receivedAt.gte && recTime < where.receivedAt.gte.getTime()) return false;
      if (where.receivedAt.lte && recTime > where.receivedAt.lte.getTime()) return false;
    }
    if (Array.isArray(where.OR)) {
      const linkedCustomer = e.customerId
        ? state.customers.find((c) => c.id === e.customerId && c.businessId === e.businessId) ??
          null
        : null;
      const matched = where.OR.some((clause: any) => {
        for (const field of [
          'title',
          'description',
          'source',
          'prospectName',
          'prospectCompany',
        ] as const) {
          const cond = clause[field];
          if (!cond) continue;
          if (matchesStringCondition(e[field], cond)) {
            return true;
          }
        }
        if (clause.customer && linkedCustomer) {
          if (
            clause.customer.name &&
            matchesStringCondition(linkedCustomer.name, clause.customer.name)
          ) {
            return true;
          }
          if (
            clause.customer.companyName &&
            matchesStringCondition(linkedCustomer.companyName, clause.customer.companyName)
          ) {
            return true;
          }
        }
        return false;
      });
      if (!matched) return false;
    }
    return true;
  }

  function projectEnquiry(rec: MockEnquiry, select?: Record<string, any>) {
    const linkedCustomer = rec.customerId
      ? state.customers.find((c) => c.id === rec.customerId && c.businessId === rec.businessId) ??
        null
      : null;

    const now = new Date();
    const normalized = {
      id: rec.id,
      businessId: rec.businessId,
      customerId: rec.customerId ?? null,
      customer: linkedCustomer
        ? {
            id: linkedCustomer.id,
            name: linkedCustomer.name,
            companyName: linkedCustomer.companyName ?? null,
            archivedAt: linkedCustomer.archivedAt ?? null,
          }
        : null,
      prospectName: rec.prospectName ?? null,
      prospectPhone: rec.prospectPhone ?? null,
      prospectEmail: rec.prospectEmail ?? null,
      prospectCompany: rec.prospectCompany ?? null,
      title: rec.title,
      description: rec.description ?? null,
      source: rec.source ?? '',
      status: rec.status ?? ('NEW' as EnquiryStatus),
      estimatedValue:
        rec.estimatedValue === null || rec.estimatedValue === undefined
          ? null
          : new Prisma.Decimal(rec.estimatedValue),
      currency: rec.currency ?? ('NGN' as CurrencyCode),
      receivedAt: rec.receivedAt ?? now,
      nextFollowUpAt: rec.nextFollowUpAt ?? null,
      lostReason: rec.lostReason ?? null,
      archivedAt: rec.archivedAt ?? null,
      createdAt: rec.createdAt ?? now,
      updatedAt: rec.updatedAt ?? now,
    };

    if (!select) return normalized;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(select)) {
      if (key === 'customer' && select.customer) {
        if (!normalized.customer) {
          out.customer = null;
        } else if (typeof select.customer === 'object' && select.customer.select) {
          const custOut: Record<string, unknown> = {};
          for (const cKey of Object.keys(select.customer.select)) {
            if (select.customer.select[cKey]) {
              custOut[cKey] = (normalized.customer as Record<string, unknown>)[cKey];
            }
          }
          out.customer = custOut;
        } else {
          out.customer = normalized.customer;
        }
      } else if (select[key]) {
        out[key] = (normalized as Record<string, unknown>)[key];
      }
    }
    return out;
  }

  function matchesTaskWhere(t: MockTask, where: any): boolean {
    if (!where) return true;
    if (where.id && t.id !== where.id) return false;
    if (where.businessId && t.businessId !== where.businessId) return false;

    const archivedAt = t.archivedAt ?? null;
    if (where.archivedAt === null && archivedAt !== null) return false;
    if (where.archivedAt?.not === null && archivedAt === null) return false;

    if (where.status) {
      if (typeof where.status === 'string') {
        if ((t.status ?? 'OPEN') !== where.status) return false;
      } else if (Array.isArray(where.status.in)) {
        if (!where.status.in.includes(t.status ?? 'OPEN')) return false;
      }
    }

    if (where.priority && (t.priority ?? 'MEDIUM') !== where.priority) return false;
    if ('customerId' in where && where.customerId !== undefined) {
      if (where.customerId === null) {
        if ((t.customerId ?? null) !== null) return false;
      } else if (t.customerId !== where.customerId) {
        return false;
      }
    }
    if ('enquiryId' in where && where.enquiryId !== undefined) {
      if (where.enquiryId === null) {
        if ((t.enquiryId ?? null) !== null) return false;
      } else if (t.enquiryId !== where.enquiryId) {
        return false;
      }
    }
    if (where.assigneeId && t.assigneeId !== where.assigneeId) return false;

    if ('dueAt' in where) {
      if (where.dueAt === null) {
        if ((t.dueAt ?? null) !== null) return false;
      } else if (where.dueAt && typeof where.dueAt === 'object') {
        if (!t.dueAt) return false;
        const dueMs = t.dueAt.getTime();
        if (where.dueAt.gte && dueMs < where.dueAt.gte.getTime()) return false;
        if (where.dueAt.lte && dueMs > where.dueAt.lte.getTime()) return false;
        if (where.dueAt.lt && !(dueMs < where.dueAt.lt.getTime())) return false;
      }
    }

    if (Array.isArray(where.AND)) {
      for (const subWhere of where.AND) {
        if (!matchesTaskWhere(t, subWhere)) return false;
      }
    }

    if (Array.isArray(where.OR)) {
      const linkedCustomer = t.customerId
        ? state.customers.find((c) => c.id === t.customerId && c.businessId === t.businessId) ??
          null
        : null;
      const linkedEnquiry = t.enquiryId
        ? state.enquiries.find((e) => e.id === t.enquiryId && e.businessId === t.businessId) ??
          null
        : null;

      const matched = where.OR.some((clause: any) => {
        if (clause.dueAt !== undefined || clause.status !== undefined) {
          return matchesTaskWhere(t, clause);
        }
        for (const field of ['title', 'description'] as const) {
          const cond = clause[field];
          if (!cond) continue;
          if (matchesStringCondition(t[field], cond)) {
            return true;
          }
        }
        if (clause.customer && linkedCustomer) {
          if (
            clause.customer.name &&
            matchesStringCondition(linkedCustomer.name, clause.customer.name)
          ) {
            return true;
          }
          if (
            clause.customer.companyName &&
            matchesStringCondition(linkedCustomer.companyName, clause.customer.companyName)
          ) {
            return true;
          }
        }
        if (clause.enquiry && linkedEnquiry) {
          if (
            clause.enquiry.title &&
            matchesStringCondition(linkedEnquiry.title, clause.enquiry.title)
          ) {
            return true;
          }
        }
        return false;
      });
      if (!matched) return false;
    }

    return true;
  }

  function projectRelationSelection(
    sourceObj: Record<string, unknown> | null,
    selectClause: any
  ): Record<string, unknown> | null {
    if (!sourceObj) return null;
    if (typeof selectClause === 'object' && selectClause.select) {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(selectClause.select)) {
        if (selectClause.select[key]) {
          out[key] = sourceObj[key];
        }
      }
      return out;
    }
    return sourceObj;
  }

  function projectTask(rec: MockTask, select?: Record<string, any>) {
    const linkedCustomer = rec.customerId
      ? state.customers.find((c) => c.id === rec.customerId && c.businessId === rec.businessId) ??
        null
      : null;
    const linkedEnquiry = rec.enquiryId
      ? state.enquiries.find((e) => e.id === rec.enquiryId && e.businessId === rec.businessId) ??
        null
      : null;
    const linkedAssignee = rec.assigneeId
      ? state.users.find((u) => u.id === rec.assigneeId) ?? null
      : null;

    const now = new Date();
    const normalized = {
      id: rec.id,
      businessId: rec.businessId,
      customerId: rec.customerId ?? null,
      enquiryId: rec.enquiryId ?? null,
      assigneeId: rec.assigneeId ?? null,
      customer: linkedCustomer
        ? {
            id: linkedCustomer.id,
            name: linkedCustomer.name,
            companyName: linkedCustomer.companyName ?? null,
            archivedAt: linkedCustomer.archivedAt ?? null,
          }
        : null,
      enquiry: linkedEnquiry
        ? {
            id: linkedEnquiry.id,
            title: linkedEnquiry.title,
            status: linkedEnquiry.status ?? 'NEW',
            customerId: linkedEnquiry.customerId ?? null,
            archivedAt: linkedEnquiry.archivedAt ?? null,
          }
        : null,
      assignee: linkedAssignee
        ? {
            id: linkedAssignee.id,
            name: linkedAssignee.name,
            email: linkedAssignee.email,
          }
        : null,
      title: rec.title,
      description: rec.description ?? null,
      status: rec.status ?? ('OPEN' as TaskStatus),
      priority: rec.priority ?? ('MEDIUM' as TaskPriority),
      dueAt: rec.dueAt ?? null,
      completedAt: rec.completedAt ?? null,
      archivedAt: rec.archivedAt ?? null,
      createdAt: rec.createdAt ?? now,
      updatedAt: rec.updatedAt ?? now,
    };

    if (!select) return normalized;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(select)) {
      if (key === 'customer' && select.customer) {
        out.customer = projectRelationSelection(normalized.customer, select.customer);
      } else if (key === 'enquiry' && select.enquiry) {
        out.enquiry = projectRelationSelection(normalized.enquiry, select.enquiry);
      } else if (key === 'assignee' && select.assignee) {
        out.assignee = projectRelationSelection(normalized.assignee, select.assignee);
      } else if (select[key]) {
        out[key] = (normalized as Record<string, unknown>)[key];
      }
    }
    return out;
  }

  function sortFollowUps(rows: MockFollowUp[], orderBy: any): MockFollowUp[] {
    const orderList = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
    if (orderList.length === 0) return rows;
    const statusOrder: Record<string, number> = {
      PENDING: 0,
      COMPLETED: 1,
      CANCELLED: 2,
    };
    return [...rows].sort((a, b) => {
      for (const clause of orderList) {
        if (clause.dueAt) {
          const diff = (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0);
          if (diff !== 0) return clause.dueAt === 'asc' ? diff : -diff;
        }
        if (clause.createdAt) {
          const diff = (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
          if (diff !== 0) return clause.createdAt === 'asc' ? diff : -diff;
        }
        if (clause.updatedAt) {
          const diff = (a.updatedAt?.getTime() ?? 0) - (b.updatedAt?.getTime() ?? 0);
          if (diff !== 0) return clause.updatedAt === 'asc' ? diff : -diff;
        }
        if (clause.status) {
          const diff =
            (statusOrder[a.status ?? 'PENDING'] ?? 0) -
            (statusOrder[b.status ?? 'PENDING'] ?? 0);
          if (diff !== 0) return clause.status === 'asc' ? diff : -diff;
        }
        if (clause.id) {
          const cmp = a.id.localeCompare(b.id);
          if (cmp !== 0) return clause.id === 'asc' ? cmp : -cmp;
        }
      }
      return 0;
    });
  }

  function matchesFollowUpWhere(f: MockFollowUp, where: any): boolean {
    if (!where) return true;
    if (where.id && f.id !== where.id) return false;
    if (where.businessId && f.businessId !== where.businessId) return false;

    if (where.status) {
      if (typeof where.status === 'string') {
        if ((f.status ?? 'PENDING') !== where.status) return false;
      } else if (Array.isArray(where.status.in)) {
        if (!where.status.in.includes(f.status ?? 'PENDING')) return false;
      }
    }

    if ('customerId' in where && where.customerId !== undefined) {
      if (where.customerId === null) {
        if ((f.customerId ?? null) !== null) return false;
      } else if (f.customerId !== where.customerId) {
        return false;
      }
    }
    if ('enquiryId' in where && where.enquiryId !== undefined) {
      if (where.enquiryId === null) {
        if ((f.enquiryId ?? null) !== null) return false;
      } else if (f.enquiryId !== where.enquiryId) {
        return false;
      }
    }
    if ('taskId' in where && where.taskId !== undefined) {
      if (where.taskId === null) {
        if ((f.taskId ?? null) !== null) return false;
      } else if (f.taskId !== where.taskId) {
        return false;
      }
    }

    if (where.dueAt && typeof where.dueAt === 'object') {
      const dueMs = f.dueAt?.getTime() ?? 0;
      if (where.dueAt.gte && dueMs < where.dueAt.gte.getTime()) return false;
      if (where.dueAt.lte && dueMs > where.dueAt.lte.getTime()) return false;
      if (where.dueAt.lt && !(dueMs < where.dueAt.lt.getTime())) return false;
    }

    if (Array.isArray(where.AND)) {
      for (const subWhere of where.AND) {
        if (!matchesFollowUpWhere(f, subWhere)) return false;
      }
    }

    if (Array.isArray(where.OR)) {
      const linkedCustomer = f.customerId
        ? state.customers.find((c) => c.id === f.customerId && c.businessId === f.businessId) ??
          null
        : null;
      const linkedEnquiry = f.enquiryId
        ? state.enquiries.find((e) => e.id === f.enquiryId && e.businessId === f.businessId) ??
          null
        : null;
      const linkedTask = f.taskId
        ? state.tasks.find((t) => t.id === f.taskId && t.businessId === f.businessId) ?? null
        : null;

      const matched = where.OR.some((clause: any) => {
        if (
          clause.dueAt !== undefined ||
          clause.status !== undefined ||
          clause.enquiryId !== undefined ||
          clause.customerId !== undefined ||
          clause.taskId !== undefined
        ) {
          return matchesFollowUpWhere(f, clause);
        }
        for (const field of ['notes', 'outcome'] as const) {
          const cond = clause[field];
          if (!cond) continue;
          if (matchesStringCondition(f[field], cond)) {
            return true;
          }
        }
        if (clause.customer && linkedCustomer) {
          if (
            clause.customer.name &&
            matchesStringCondition(linkedCustomer.name, clause.customer.name)
          ) {
            return true;
          }
          if (
            clause.customer.companyName &&
            matchesStringCondition(linkedCustomer.companyName, clause.customer.companyName)
          ) {
            return true;
          }
        }
        if (clause.enquiry && linkedEnquiry) {
          if (
            clause.enquiry.title &&
            matchesStringCondition(linkedEnquiry.title, clause.enquiry.title)
          ) {
            return true;
          }
        }
        if (clause.task && linkedTask) {
          if (clause.task.title && matchesStringCondition(linkedTask.title, clause.task.title)) {
            return true;
          }
          const taskWhere = clause.task.is ?? clause.task;
          if (
            taskWhere &&
            typeof taskWhere === 'object' &&
            !clause.task.title &&
            matchesTaskWhere(linkedTask, taskWhere)
          ) {
            return true;
          }
        }
        return false;
      });
      if (!matched) return false;
    }

    return true;
  }

  function projectFollowUp(rec: MockFollowUp, select?: Record<string, any>) {
    const linkedCustomer = rec.customerId
      ? state.customers.find((c) => c.id === rec.customerId && c.businessId === rec.businessId) ??
        null
      : null;
    const linkedEnquiry = rec.enquiryId
      ? state.enquiries.find((e) => e.id === rec.enquiryId && e.businessId === rec.businessId) ??
        null
      : null;
    const linkedTask = rec.taskId
      ? state.tasks.find((t) => t.id === rec.taskId && t.businessId === rec.businessId) ?? null
      : null;

    const now = new Date();
    const normalized = {
      id: rec.id,
      businessId: rec.businessId,
      customerId: rec.customerId ?? null,
      enquiryId: rec.enquiryId ?? null,
      taskId: rec.taskId ?? null,
      customer: linkedCustomer
        ? {
            id: linkedCustomer.id,
            name: linkedCustomer.name,
            companyName: linkedCustomer.companyName ?? null,
            archivedAt: linkedCustomer.archivedAt ?? null,
          }
        : null,
      enquiry: linkedEnquiry
        ? {
            id: linkedEnquiry.id,
            title: linkedEnquiry.title,
            status: linkedEnquiry.status ?? 'NEW',
            customerId: linkedEnquiry.customerId ?? null,
            nextFollowUpAt: linkedEnquiry.nextFollowUpAt ?? null,
            archivedAt: linkedEnquiry.archivedAt ?? null,
          }
        : null,
      task: linkedTask
        ? {
            id: linkedTask.id,
            title: linkedTask.title,
            status: linkedTask.status ?? 'OPEN',
            priority: linkedTask.priority ?? 'MEDIUM',
            customerId: linkedTask.customerId ?? null,
            enquiryId: linkedTask.enquiryId ?? null,
            archivedAt: linkedTask.archivedAt ?? null,
          }
        : null,
      dueAt: rec.dueAt ?? now,
      status: rec.status ?? ('PENDING' as FollowUpStatus),
      notes: rec.notes ?? null,
      outcome: rec.outcome ?? null,
      completedAt: rec.completedAt ?? null,
      createdAt: rec.createdAt ?? now,
      updatedAt: rec.updatedAt ?? now,
    };

    if (!select) return normalized;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(select)) {
      if (key === 'customer' && select.customer) {
        out.customer = projectRelationSelection(normalized.customer, select.customer);
      } else if (key === 'enquiry' && select.enquiry) {
        out.enquiry = projectRelationSelection(normalized.enquiry, select.enquiry);
      } else if (key === 'task' && select.task) {
        out.task = projectRelationSelection(normalized.task, select.task);
      } else if (select[key]) {
        out[key] = (normalized as Record<string, unknown>)[key];
      }
    }
    return out;
  }

  return {
    state,
    prismaMock: buildClient(state) as any,
  };
}
