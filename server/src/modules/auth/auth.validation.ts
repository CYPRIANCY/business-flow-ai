import { z } from 'zod';
import { normalizedEmailSchema } from '../../utils/normalization.js';
import { MAX_PASSWORD_UTF8_BYTES, validatePasswordStrength } from '../../utils/password.js';

export const passwordPolicySchema = z.string().superRefine((value, ctx) => {
  const error = validatePasswordStrength(value);
  if (error) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: error,
    });
  }
});

export const registerBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(120, 'Full name must be 120 characters or fewer.'),
    email: normalizedEmailSchema,
    password: passwordPolicySchema,
    businessName: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z
        .string()
        .trim()
        .min(2, 'Business name must be at least 2 characters.')
        .max(160, 'Business name must be 160 characters or fewer.')
        .optional()
    ),
  })
  .strict();

export const loginBodySchema = z
  .object({
    email: normalizedEmailSchema,
    password: z
      .string()
      .min(1, 'Password is required.')
      .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_UTF8_BYTES,
        'Invalid email or password.'
      ),
  })
  .strict();

export const verifyEmailQuerySchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(16, 'Invalid verification token.')
      .max(256, 'Invalid verification token.'),
  })
  .strict();

export const resendVerificationBodySchema = z
  .object({
    email: normalizedEmailSchema,
  })
  .strict();

const resetTokenSchema = z
  .string()
  .trim()
  .min(16, 'Invalid password reset token.')
  .max(256, 'Invalid password reset token.')
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid password reset token.');

export const forgotPasswordBodySchema = z
  .object({
    email: normalizedEmailSchema,
  })
  .strict();

export const validateResetTokenBodySchema = z
  .object({
    token: resetTokenSchema,
  })
  .strict();

export const resetPasswordBodySchema = z
  .object({
    token: resetTokenSchema,
    password: passwordPolicySchema,
  })
  .strict();

export type RegisterInput = z.infer<typeof registerBodySchema>;
export type LoginInput = z.infer<typeof loginBodySchema>;
export type VerifyEmailQuery = z.infer<typeof verifyEmailQuerySchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationBodySchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordBodySchema>;
export type ValidateResetTokenInput = z.infer<typeof validateResetTokenBodySchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordBodySchema>;
