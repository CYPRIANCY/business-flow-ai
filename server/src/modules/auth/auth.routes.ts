import { Router, type RequestHandler } from 'express';
import { requireAuth, requireWorkspace } from '../../middleware/auth.js';
import { requireSameOrigin } from '../../middleware/csrfOrigin.js';
import {
  authRateLimiter,
  forgotPasswordRateLimiter,
  resendVerificationRateLimiter,
  resetPasswordRateLimiter,
  resetTokenValidationRateLimiter,
  verifyEmailRateLimiter,
} from '../../middleware/rateLimiter.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { createAuthController } from './auth.controller.js';
import { defaultAuthService, type AuthService } from './auth.service.js';
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  resendVerificationBodySchema,
  resetPasswordBodySchema,
  validateResetTokenBodySchema,
  verifyEmailQuerySchema,
} from './auth.validation.js';

export interface AuthRouterDeps {
  authService?: AuthService;
  requireAuthMiddleware?: RequestHandler;
  requireWorkspaceMiddleware?: RequestHandler;
  loginLimiter?: RequestHandler;
  resendLimiter?: RequestHandler;
  verifyEmailLimiter?: RequestHandler;
  forgotPasswordLimiter?: RequestHandler;
  resetTokenValidationLimiter?: RequestHandler;
  resetPasswordLimiter?: RequestHandler;
}

export function createAuthRouter(deps: AuthRouterDeps = {}) {
  const router = Router();
  const controller = createAuthController(deps.authService ?? defaultAuthService);
  const authGuard = deps.requireAuthMiddleware ?? requireAuth;
  const workspaceGuard = deps.requireWorkspaceMiddleware ?? requireWorkspace;
  const loginLimiter = deps.loginLimiter ?? authRateLimiter;
  const resendLimiter = deps.resendLimiter ?? resendVerificationRateLimiter;
  const verifyLimiter = deps.verifyEmailLimiter ?? verifyEmailRateLimiter;
  const forgotLimiter = deps.forgotPasswordLimiter ?? forgotPasswordRateLimiter;
  const validateResetLimiter =
    deps.resetTokenValidationLimiter ?? resetTokenValidationRateLimiter;
  const resetLimiter = deps.resetPasswordLimiter ?? resetPasswordRateLimiter;

  router.post(
    '/register',
    loginLimiter,
    requireSameOrigin,
    validateRequest({ body: registerBodySchema }),
    controller.register
  );

  router.get(
    '/verify-email',
    verifyLimiter,
    validateRequest({ query: verifyEmailQuerySchema }),
    controller.verifyEmail
  );

  router.post(
    '/resend-verification',
    resendLimiter,
    requireSameOrigin,
    validateRequest({ body: resendVerificationBodySchema }),
    controller.resendVerification
  );

  router.post(
    '/login',
    loginLimiter,
    requireSameOrigin,
    validateRequest({ body: loginBodySchema }),
    controller.login
  );

  router.post(
    '/forgot-password',
    forgotLimiter,
    requireSameOrigin,
    validateRequest({ body: forgotPasswordBodySchema }),
    controller.forgotPassword
  );

  router.post(
    '/reset-password/validate',
    validateResetLimiter,
    requireSameOrigin,
    validateRequest({ body: validateResetTokenBodySchema }),
    controller.validateResetToken
  );

  router.post(
    '/reset-password',
    resetLimiter,
    requireSameOrigin,
    validateRequest({ body: resetPasswordBodySchema }),
    controller.resetPassword
  );

  router.post('/logout', requireSameOrigin, authGuard, controller.logout);

  router.get('/me', authGuard, workspaceGuard, controller.me);

  return router;
}
