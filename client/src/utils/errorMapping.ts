import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiClientError } from '../api/client';

export interface MappedApiError {
  code: string;
  status: number;
  message: string;
  fieldErrors: Record<string, string[]>;
  isRetryable: boolean;
}

const KNOWN_ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: 'Please review the highlighted fields and correct any invalid values.',
  LINK_MISMATCH:
    'The selected customer, enquiry, and task links do not match each other. Please check the selected relationships.',
  ARCHIVED_CUSTOMER_LINK:
    'This customer is archived and cannot be linked to new records. Please choose an active customer.',
  ARCHIVED_ENQUIRY_LINK:
    'This enquiry is archived and cannot be linked to new records. Please choose an active enquiry.',
  ARCHIVED_TASK_LINK:
    'This task is archived and cannot be linked to new records. Please choose an active task.',
  CUSTOMER_NOT_FOUND: 'The requested customer could not be found in this workspace.',
  ENQUIRY_NOT_FOUND: 'The requested enquiry could not be found in this workspace.',
  TASK_NOT_FOUND: 'The requested task could not be found in this workspace.',
  FOLLOW_UP_NOT_FOUND: 'The requested follow-up could not be found in this workspace.',
  FORBIDDEN_ASSIGNEE: 'The selected assignee is not a member of this workspace.',
  RATE_LIMITED: 'Too many requests were sent in a short time. Please wait a moment and try again.',
  NETWORK_ERROR: 'Unable to reach the server. Please check your connection and try again.',
  EMAIL_NOT_VERIFIED: 'Please verify your email address before accessing workspace data.',
  UNAUTHORIZED: 'Your session has expired. Please sign in again to continue.',
  INVALID_ORIGIN: 'This action was blocked for security reasons. Please refresh the page and try again.',
  CONFLICT: 'A record with these details already exists.',
  CONSTRAINT_VIOLATION: 'The submitted values violate a business rule or constraint.',
  INVALID_REFERENCE: 'One of the referenced records is unavailable or cannot be linked.',
  INTERNAL_SERVER_ERROR: 'An unexpected server error occurred. Please try again shortly.',
};

const RETRYABLE_CODES = new Set([
  'NETWORK_ERROR',
  'RATE_LIMITED',
  'INTERNAL_SERVER_ERROR',
  'DATABASE_UNAVAILABLE',
]);

function looksInternalErrorMessage(message: string): boolean {
  return /\b(prisma|postgres|sqlstate|select\s+.+\s+from|stack|econnrefused|typeerror|referenceerror)\b/i.test(
    message
  );
}

export function mapApiError(error: unknown): MappedApiError {
  if (error instanceof ApiClientError) {
    const code = error.code || 'REQUEST_FAILED';
    const fieldErrors = error.details ? { ...error.details } : {};
    const fallbackMessage =
      KNOWN_ERROR_MESSAGES[code] ?? 'An unexpected error occurred. Please try again.';
    const rawMessage = error.message?.trim() ?? '';

    const safeMessage =
      rawMessage && !looksInternalErrorMessage(rawMessage)
        ? rawMessage
        : fallbackMessage;

    return {
      code,
      status: error.status,
      message: safeMessage,
      fieldErrors,
      isRetryable: RETRYABLE_CODES.has(code) || error.status >= 500 || error.status === 0,
    };
  }

  if (error instanceof Error) {
    const rawMessage = error.message?.trim() ?? '';
    return {
      code: 'UNKNOWN_ERROR',
      status: 0,
      message:
        rawMessage && !looksInternalErrorMessage(rawMessage)
          ? rawMessage
          : 'An unexpected error occurred. Please try again.',
      fieldErrors: {},
      isRetryable: false,
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    status: 0,
    message: 'An unexpected error occurred. Please try again.',
    fieldErrors: {},
    isRetryable: false,
  };
}

export function getFirstFieldError(
  fieldErrors: Record<string, string[]>,
  field: string
): string | undefined {
  const messages = fieldErrors[field];
  return messages && messages.length > 0 ? messages[0] : undefined;
}

/**
 * Applies backend `details` validation errors onto matching React Hook Form fields
 * and returns any remaining field messages that did not match a visible form field.
 */
export function applyServerValidationErrors<TFieldValues extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<TFieldValues>,
  allowedFields?: readonly (Path<TFieldValues> & string)[]
): string[] {
  const mapped = mapApiError(error);
  const unmappedMessages: string[] = [];

  for (const [field, messages] of Object.entries(mapped.fieldErrors)) {
    if (!messages || messages.length === 0) continue;

    if (allowedFields && !allowedFields.includes(field as Path<TFieldValues> & string)) {
      unmappedMessages.push(messages[0]);
      continue;
    }

    setError(field as Path<TFieldValues>, {
      type: 'server',
      message: messages[0],
    });
  }

  return unmappedMessages;
}
