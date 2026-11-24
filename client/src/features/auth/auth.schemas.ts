import { z } from 'zod';

export const MIN_PASSWORD_CHARS = 8;
export const MAX_PASSWORD_UTF8_BYTES = 72;

export function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function evaluatePasswordPolicy(password: string) {
  const hasMinLength = password.length >= MIN_PASSWORD_CHARS;
  const withinMaxBytes = getUtf8ByteLength(password) <= MAX_PASSWORD_UTF8_BYTES;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);

  return {
    hasMinLength,
    withinMaxBytes,
    hasLetter,
    hasNumber,
    isValid:
      password.trim().length > 0 &&
      hasMinLength &&
      withinMaxBytes &&
      hasLetter &&
      hasNumber,
  };
}

const emailFieldSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Please enter a valid email address.')
  .max(255, 'Email address must be 255 characters or fewer.');

export const passwordPolicyFieldSchema = z
  .string()
  .min(1, 'Password is required.')
  .superRefine((value, ctx) => {
    if (value.trim().length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Password is required.' });
      return;
    }
    if (value.length < MIN_PASSWORD_CHARS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Password must be at least ${MIN_PASSWORD_CHARS} characters long.`,
      });
      return;
    }
    if (getUtf8ByteLength(value) > MAX_PASSWORD_UTF8_BYTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Password must not exceed ${MAX_PASSWORD_UTF8_BYTES} UTF-8 bytes.`,
      });
      return;
    }
    if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Password must contain at least one letter and one number.',
      });
    }
  });

export const registerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120, 'Full name must be 120 characters or fewer.'),
  email: emailFieldSchema,
  password: passwordPolicyFieldSchema,
  businessName: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || value.length >= 2,
      'Business name must be at least 2 characters when provided.'
    )
    .refine(
      (value) => value.length <= 160,
      'Business name must be 160 characters or fewer.'
    )
    .optional(),
});

export const loginFormSchema = z.object({
  email: emailFieldSchema,
  password: z
    .string()
    .min(1, 'Password is required.')
    .refine(
      (value) => getUtf8ByteLength(value) <= MAX_PASSWORD_UTF8_BYTES,
      'Password exceeds the maximum allowed length.'
    ),
});

export const resendVerificationFormSchema = z.object({
  email: emailFieldSchema,
});

export const forgotPasswordFormSchema = z.object({
  email: emailFieldSchema,
});

export const resetPasswordFormSchema = z
  .object({
    password: passwordPolicyFieldSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type RegisterFormValues = z.infer<typeof registerFormSchema>;
export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type ResendVerificationFormValues = z.infer<typeof resendVerificationFormSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordFormSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>;
