import { AppError } from './AppError.js';

export interface WorkspaceScopedLookupDelegate {
  findFirst(args: { where: { id: string; businessId: string }; select: { id: true } }): Promise<{ id: string } | null>;
}

export interface WorkspaceMembershipLookupDelegate {
  findFirst(args: {
    where: { userId: string; businessId: string };
    select: { id: true };
  }): Promise<{ id: true } | { id: string } | null>;
}

export interface WorkspaceLinkValidationClients {
  customer: WorkspaceScopedLookupDelegate;
  enquiry: WorkspaceScopedLookupDelegate;
  task: WorkspaceScopedLookupDelegate;
  businessMember: WorkspaceMembershipLookupDelegate;
}

export interface WorkspaceLinkInput {
  customerId?: string | null;
  enquiryId?: string | null;
  taskId?: string | null;
  assigneeId?: string | null;
}

/**
 * Enforces strict same-workspace validation for every linked record before
 * creating or updating enquiries, tasks, or follow-ups.
 */
export async function validateSameWorkspaceLinks(
  db: WorkspaceLinkValidationClients,
  businessId: string,
  links: WorkspaceLinkInput
): Promise<void> {
  if (links.customerId) {
    const customer = await db.customer.findFirst({
      where: { id: links.customerId, businessId },
      select: { id: true },
    });
    if (!customer) {
      throw new AppError(
        'The selected customer does not exist in this workspace.',
        404,
        'CUSTOMER_NOT_FOUND'
      );
    }
  }

  if (links.enquiryId) {
    const enquiry = await db.enquiry.findFirst({
      where: { id: links.enquiryId, businessId },
      select: { id: true },
    });
    if (!enquiry) {
      throw new AppError(
        'The selected enquiry does not exist in this workspace.',
        404,
        'ENQUIRY_NOT_FOUND'
      );
    }
  }

  if (links.taskId) {
    const task = await db.task.findFirst({
      where: { id: links.taskId, businessId },
      select: { id: true },
    });
    if (!task) {
      throw new AppError(
        'The selected task does not exist in this workspace.',
        404,
        'TASK_NOT_FOUND'
      );
    }
  }

  if (links.assigneeId) {
    const member = await db.businessMember.findFirst({
      where: { userId: links.assigneeId, businessId },
      select: { id: true },
    });
    if (!member) {
      throw new AppError(
        'The selected assignee is not a member of this workspace.',
        403,
        'FORBIDDEN_ASSIGNEE'
      );
    }
  }
}
