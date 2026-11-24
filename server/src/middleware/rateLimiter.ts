import rateLimit from 'express-rate-limit';

export function createAuthRateLimiter(maxAttempts = 20) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts. Please try again in 15 minutes.',
      },
    },
  });
}

export function createResendVerificationRateLimiter(maxAttempts = 5) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many verification email requests. Please try again later.',
      },
    },
  });
}

export function createVerifyEmailRateLimiter(maxAttempts = 10) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many verification attempts. Please try again later.',
      },
    },
  });
}

export function createForgotPasswordRateLimiter(maxAttempts = 5) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many password reset requests. Please try again later.',
      },
    },
  });
}

export function createResetPasswordRateLimiter(maxAttempts = 10) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many password reset attempts. Please try again later.',
      },
    },
  });
}

export const authRateLimiter = createAuthRateLimiter(20);
export const resendVerificationRateLimiter = createResendVerificationRateLimiter(5);
export const verifyEmailRateLimiter = createVerifyEmailRateLimiter(10);
export const forgotPasswordRateLimiter = createForgotPasswordRateLimiter(5);
export const resetTokenValidationRateLimiter = createResetPasswordRateLimiter(10);
export const resetPasswordRateLimiter = createResetPasswordRateLimiter(10);

export function createApiRateLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please slow down and try again shortly.',
      },
    },
  });
}

export const apiRateLimiter = createApiRateLimiter(120);
