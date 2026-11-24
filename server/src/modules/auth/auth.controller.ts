import type { Request, Response } from 'express';
import { getAuthCookieConfig } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultAuthService, type AuthService } from './auth.service.js';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  ResetPasswordInput,
  ValidateResetTokenInput,
  VerifyEmailQuery,
} from './auth.validation.js';

export function createAuthController(authService: AuthService = defaultAuthService) {
  const register = asyncHandler(async (req: Request, res: Response) => {
    const input = req.body as RegisterInput;
    const result = await authService.register(input);

    return res.status(202).json({
      success: true,
      data: result,
    });
  });

  const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.query as VerifyEmailQuery;
    const result = await authService.verifyEmail(token);

    return res.status(200).json({
      success: true,
      data: result,
    });
  });

  const resendVerification = asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body as ResendVerificationInput;
    const result = await authService.resendVerification(email);

    return res.status(200).json({
      success: true,
      data: {
        message: result.message,
      },
    });
  });

  const login = asyncHandler(async (req: Request, res: Response) => {
    const input = req.body as LoginInput;
    const cookieConfig = getAuthCookieConfig();
    const previousRawSessionToken =
      typeof req.signedCookies?.[cookieConfig.cookieName] === 'string'
        ? req.signedCookies[cookieConfig.cookieName]
        : undefined;

    const result = await authService.login(input, {
      previousRawSessionToken,
      userAgent: req.get('user-agent'),
      ipAddress: req.ip,
    });

    res.cookie(cookieConfig.cookieName, result.rawSessionToken, {
      httpOnly: cookieConfig.httpOnly,
      signed: true,
      secure: cookieConfig.secure,
      sameSite: cookieConfig.sameSite,
      path: cookieConfig.path,
      maxAge: cookieConfig.maxAgeMs,
    });

    return res.status(200).json({
      success: true,
      data: {
        user: result.user,
        workspace: result.workspace,
      },
    });
  });

  const logout = asyncHandler(async (req: Request, res: Response) => {
    if (!req.authSession) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    await authService.logout(req.authSession.sessionId);

    const cookieConfig = getAuthCookieConfig();
    res.clearCookie(cookieConfig.cookieName, {
      httpOnly: cookieConfig.httpOnly,
      secure: cookieConfig.secure,
      sameSite: cookieConfig.sameSite,
      path: cookieConfig.path,
    });

    return res.status(200).json({
      success: true,
      data: {
        loggedOut: true,
      },
    });
  });

  const me = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: req.auth.user.id,
          name: req.auth.user.name,
          email: req.auth.user.email,
          emailVerified: true,
          emailVerifiedAt: req.auth.user.emailVerifiedAt,
          welcomeEmailStatus: req.auth.user.welcomeEmailStatus,
          createdAt: req.auth.user.createdAt,
        },
        workspace: req.auth.workspace,
      },
    });
  });

  const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body as ForgotPasswordInput;
    const result = await authService.requestPasswordReset(email);

    return res.status(200).json({
      success: true,
      data: result,
    });
  });

  const validateResetToken = asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body as ValidateResetTokenInput;
    const result = await authService.validatePasswordResetToken(token);

    return res.status(200).json({
      success: true,
      data: result,
    });
  });

  const resetPassword = asyncHandler(async (req: Request, res: Response) => {
    const { token, password } = req.body as ResetPasswordInput;
    const result = await authService.resetPassword(token, password);

    const cookieConfig = getAuthCookieConfig();
    res.clearCookie(cookieConfig.cookieName, {
      httpOnly: cookieConfig.httpOnly,
      secure: cookieConfig.secure,
      sameSite: cookieConfig.sameSite,
      path: cookieConfig.path,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  });

  return {
    register,
    verifyEmail,
    resendVerification,
    login,
    logout,
    me,
    forgotPassword,
    validateResetToken,
    resetPassword,
  };
}
