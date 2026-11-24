import type {
  AuthSessionData,
  ForgotPasswordRequest,
  ForgotPasswordResponseData,
  LoginRequest,
  LogoutResponseData,
  RegisterRequest,
  RegisterResponseData,
  ResendVerificationRequest,
  ResendVerificationResponseData,
  ResetPasswordRequest,
  ResetPasswordResponseData,
  ValidateResetTokenRequest,
  ValidateResetTokenResponseData,
  VerifyEmailResponseData,
} from '../types/auth';
import { apiRequest } from './client';

export function registerAccount(payload: RegisterRequest): Promise<RegisterResponseData> {
  return apiRequest<RegisterResponseData>('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginAccount(payload: LoginRequest): Promise<AuthSessionData> {
  return apiRequest<AuthSessionData>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resendVerificationEmail(
  payload: ResendVerificationRequest
): Promise<ResendVerificationResponseData> {
  return apiRequest<ResendVerificationResponseData>('/api/v1/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyEmailToken(token: string): Promise<VerifyEmailResponseData> {
  const params = new URLSearchParams({ token });
  return apiRequest<VerifyEmailResponseData>(`/api/v1/auth/verify-email?${params.toString()}`, {
    method: 'GET',
  });
}

export function getCurrentSession(): Promise<AuthSessionData> {
  return apiRequest<AuthSessionData>('/api/v1/auth/me', {
    method: 'GET',
  });
}

export function logoutAccount(): Promise<LogoutResponseData> {
  return apiRequest<LogoutResponseData>('/api/v1/auth/logout', {
    method: 'POST',
  });
}

export function requestPasswordReset(
  payload: ForgotPasswordRequest
): Promise<ForgotPasswordResponseData> {
  return apiRequest<ForgotPasswordResponseData>('/api/v1/auth/forgot-password', {
    method: 'POST',
    cache: 'no-store',
    skipUnauthorizedHandler: true,
    body: JSON.stringify(payload),
  });
}

export function validateResetToken(
  payload: ValidateResetTokenRequest
): Promise<ValidateResetTokenResponseData> {
  return apiRequest<ValidateResetTokenResponseData>('/api/v1/auth/reset-password/validate', {
    method: 'POST',
    cache: 'no-store',
    skipUnauthorizedHandler: true,
    body: JSON.stringify(payload),
  });
}

export function resetPassword(
  payload: ResetPasswordRequest
): Promise<ResetPasswordResponseData> {
  return apiRequest<ResetPasswordResponseData>('/api/v1/auth/reset-password', {
    method: 'POST',
    cache: 'no-store',
    skipUnauthorizedHandler: true,
    body: JSON.stringify(payload),
  });
}
