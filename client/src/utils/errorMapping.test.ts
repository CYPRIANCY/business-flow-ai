import { describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../api/client';
import {
  applyServerValidationErrors,
  getFirstFieldError,
  mapApiError,
} from './errorMapping';

describe('CRM errorMapping utility', () => {
  it('maps VALIDATION_ERROR field details and extracts first field message', () => {
    const error = new ApiClientError('Validation failed.', 400, 'VALIDATION_ERROR', {
      name: ['Customer name is required.', 'Must be at least 2 characters.'],
      phone: ['Enter a valid phone number.'],
    });

    const mapped = mapApiError(error);
    expect(mapped.code).toBe('VALIDATION_ERROR');
    expect(mapped.status).toBe(400);
    expect(mapped.isRetryable).toBe(false);
    expect(getFirstFieldError(mapped.fieldErrors, 'name')).toBe('Customer name is required.');
    expect(getFirstFieldError(mapped.fieldErrors, 'phone')).toBe('Enter a valid phone number.');
    expect(getFirstFieldError(mapped.fieldErrors, 'email')).toBeUndefined();
  });

  it('maps CRM business errors and retryable network/rate-limit codes accurately', () => {
    const cases = [
      { code: 'LINK_MISMATCH', status: 400, retryable: false },
      { code: 'ARCHIVED_CUSTOMER_LINK', status: 400, retryable: false },
      { code: 'ARCHIVED_ENQUIRY_LINK', status: 400, retryable: false },
      { code: 'ARCHIVED_TASK_LINK', status: 400, retryable: false },
      { code: 'CUSTOMER_NOT_FOUND', status: 404, retryable: false },
      { code: 'ENQUIRY_NOT_FOUND', status: 404, retryable: false },
      { code: 'TASK_NOT_FOUND', status: 404, retryable: false },
      { code: 'FOLLOW_UP_NOT_FOUND', status: 404, retryable: false },
      { code: 'FORBIDDEN_ASSIGNEE', status: 403, retryable: false },
      { code: 'EMAIL_NOT_VERIFIED', status: 403, retryable: false },
      { code: 'RATE_LIMITED', status: 429, retryable: true },
      { code: 'NETWORK_ERROR', status: 0, retryable: true },
    ] as const;

    for (const item of cases) {
      const mapped = mapApiError(new ApiClientError('', item.status, item.code));
      expect(mapped.code).toBe(item.code);
      expect(mapped.status).toBe(item.status);
      expect(mapped.isRetryable).toBe(item.retryable);
      expect(mapped.message.length).toBeGreaterThan(10);
    }
  });

  it('sanitizes accidental internal SQL/Prisma error strings instead of exposing them', () => {
    const rawPrisma = new ApiClientError(
      'PrismaClientKnownRequestError: SELECT * FROM customers failed',
      500,
      'INTERNAL_SERVER_ERROR'
    );
    const mapped = mapApiError(rawPrisma);
    expect(mapped.message).toBe('An unexpected server error occurred. Please try again shortly.');
    expect(mapped.message).not.toMatch(/prisma|select/i);
    expect(mapped.isRetryable).toBe(true);
  });

  it('applies backend validation details to React Hook Form setError and returns unmapped fields', () => {
    type FormFields = { title: string; dueAt: string };
    const setError = vi.fn();
    const error = new ApiClientError('Validation failed.', 400, 'VALIDATION_ERROR', {
      title: ['Title is required.'],
      customerId: ['Selected customer was not found.'],
    });

    const unmapped = applyServerValidationErrors<FormFields>(error, setError, ['title', 'dueAt']);

    expect(setError).toHaveBeenCalledTimes(1);
    expect(setError).toHaveBeenCalledWith('title', {
      type: 'server',
      message: 'Title is required.',
    });
    expect(unmapped).toEqual(['Selected customer was not found.']);
  });
});
