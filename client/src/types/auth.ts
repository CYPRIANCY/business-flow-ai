import type { CurrencyCode } from './domain';

export type BusinessRole = 'OWNER' | 'MEMBER';
export type WelcomeEmailStatus = 'NOT_SENT' | 'SENDING' | 'SENT' | 'FAILED';

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  welcomeEmailStatus: WelcomeEmailStatus;
  createdAt: string;
}

export interface SafeWorkspaceDto {
  id: string;
  name: string;
  defaultCurrency: CurrencyCode;
  timezone: string;
  role: BusinessRole;
  createdAt: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  businessName?: string;
}

export interface RegisterResponseData {
  message: string;
  requiresEmailVerification: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthSessionData {
  user: SafeUserDto;
  workspace: SafeWorkspaceDto;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface ResendVerificationResponseData {
  message: string;
}

export interface VerifyEmailResponseData {
  verified: boolean;
  emailVerifiedAt: string;
}

export interface LogoutResponseData {
  loggedOut: boolean;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ForgotPasswordResponseData {
  message: string;
}

export interface ValidateResetTokenRequest {
  token: string;
}

export interface ValidateResetTokenResponseData {
  valid: boolean;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
}

export interface ResetPasswordResponseData {
  reset: boolean;
  message: string;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Record<string, string[]>;
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
}

export interface ApiErrorEnvelope {
  success: false;
  error: ApiErrorDetail;
}
