import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { resetPassword, validateResetToken } from '../../../api/auth.api';
import { ApiClientError } from '../../../api/client';
import type { ValidateResetTokenResponseData } from '../../../types/auth';
import { useAuth } from '../AuthContext';
import {
  resetPasswordFormSchema,
  type ResetPasswordFormValues,
} from '../auth.schemas';
import { AuthLayout } from '../components/AuthLayout';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordRequirementsList } from '../components/PasswordRequirementsList';

type ValidationStatus = 'missing' | 'validating' | 'valid' | 'invalid' | 'error';

const DEFAULT_INVALID_RESET_MESSAGE =
  'This password reset link is invalid, expired, or has already been used.';

function isPlausibleResetToken(token: string): boolean {
  return token.length >= 16 && token.length <= 256 && /^[A-Za-z0-9_-]+$/.test(token);
}

function isRecoverableValidationError(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) {
    return true;
  }
  return error.status === 0 || error.status === 429 || error.status >= 500;
}

export function ResetPasswordPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { clearClientSession } = useAuth();

  // Capture the reset token once from the initial query string before scrubbing the URL.
  const [resetToken] = useState<string>(() => searchParams.get('token')?.trim() ?? '');
  const [validationAttempt, setValidationAttempt] = useState<number>(1);
  const [validationStatus, setValidationStatus] = useState<ValidationStatus>(() => {
    if (resetToken.length === 0) return 'missing';
    if (!isPlausibleResetToken(resetToken)) return 'invalid';
    return 'validating';
  });
  const [validationError, setValidationError] = useState<string | null>(() => {
    if (resetToken.length > 0 && !isPlausibleResetToken(resetToken)) {
      return DEFAULT_INVALID_RESET_MESSAGE;
    }
    return null;
  });
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Deduplicate validation requests across React StrictMode double-effects per attempt.
  const startedAttemptRef = useRef<number | null>(null);
  const validationPromiseRef = useRef<Promise<ValidateResetTokenResponseData> | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    reset,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  const passwordValue = watch('password') ?? '';

  useEffect(() => {
    if (searchParams.has('token')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('token');
      setSearchParams(nextParams, { replace: true });
    }

    if (typeof window !== 'undefined') {
      const currentSearch = new URLSearchParams(window.location.search);
      if (currentSearch.has('token')) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('token');
        window.history.replaceState(
          null,
          '',
          `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`
        );
      }
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!resetToken) {
      setValidationStatus('missing');
      setValidationError(null);
      return;
    }

    if (!isPlausibleResetToken(resetToken)) {
      setValidationStatus('invalid');
      setValidationError(DEFAULT_INVALID_RESET_MESSAGE);
      return;
    }

    let active = true;
    setValidationStatus('validating');
    setValidationError(null);

    if (startedAttemptRef.current !== validationAttempt || !validationPromiseRef.current) {
      startedAttemptRef.current = validationAttempt;
      validationPromiseRef.current = validateResetToken({ token: resetToken });
    }

    void validationPromiseRef.current
      .then((data) => {
        if (!active) return;
        if (data.valid) {
          setValidationStatus('valid');
        } else {
          setValidationStatus('invalid');
          setValidationError(DEFAULT_INVALID_RESET_MESSAGE);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isRecoverableValidationError(error)) {
          setValidationStatus('error');
          setValidationError(
            error instanceof Error
              ? error.message
              : 'Unable to verify your password reset link right now. Please try again.'
          );
          return;
        }

        setValidationStatus('invalid');
        if (error instanceof ApiClientError && error.code === 'VALIDATION_ERROR') {
          setValidationError(DEFAULT_INVALID_RESET_MESSAGE);
        } else {
          setValidationError(
            error instanceof Error ? error.message : DEFAULT_INVALID_RESET_MESSAGE
          );
        }
      });

    return () => {
      active = false;
    };
  }, [resetToken, validationAttempt]);

  const handleRetryValidation = useCallback(() => {
    if (!resetToken || !isPlausibleResetToken(resetToken)) {
      return;
    }
    setValidationStatus('validating');
    setValidationError(null);
    setValidationAttempt((prev) => prev + 1);
  }, [resetToken]);

  const resetMutation = useMutation({
    mutationFn: resetPassword,
    onSuccess: (data) => {
      clearClientSession();
      reset();
      setSuccessMessage(
        data.message || 'Your password has been reset. Please sign in with your new password.'
      );
    },
    onError: (error) => {
      if (error instanceof ApiClientError && error.details) {
        const passwordErrors = error.details.password;
        if (passwordErrors && passwordErrors.length > 0) {
          setError('password', { type: 'server', message: passwordErrors[0] });
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (resetMutation.isPending || !resetToken) {
      return;
    }

    resetMutation.mutate({
      token: resetToken,
      password: values.password,
    });
  });

  if (successMessage) {
    return (
      <AuthLayout>
        <div role="status" className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
            Password updated
          </h1>
          <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
            {successMessage}
          </p>

          <div className="pt-2">
            <Link
              to="/login"
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] dark:focus-visible:ring-offset-[#172337]"
            >
              Sign In
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  if (validationStatus === 'missing') {
    return (
      <AuthLayout>
        <div role="alert" className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
            Reset link is missing
          </h1>
          <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
            This password reset link is incomplete or missing a security token. Request a new link
            to reset your password.
          </p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Link
              to="/forgot-password"
              className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF]"
            >
              Request New Link
            </Link>
            <Link
              to="/login"
              className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] px-5 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
            >
              Sign In
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  if (validationStatus === 'validating') {
    return (
      <AuthLayout>
        <div role="status" className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
            Validating your reset link
          </h1>
          <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
            Please wait a moment while we verify your password reset request.
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (validationStatus === 'error') {
    return (
      <AuthLayout>
        <div role="alert" className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/40 dark:bg-amber-950/50 dark:text-amber-300">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
            Unable to verify reset link
          </h1>
          <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
            {validationError ||
              'A temporary network or server issue interrupted verification. Please try again.'}
          </p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={handleRetryValidation}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF]"
            >
              Try Again
            </button>
            <Link
              to="/login"
              className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] px-5 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
            >
              Sign In
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  if (validationStatus === 'invalid') {
    return (
      <AuthLayout>
        <div role="alert" className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
            Reset link is invalid or expired
          </h1>
          <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
            {validationError || DEFAULT_INVALID_RESET_MESSAGE}
          </p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Link
              to="/forgot-password"
              className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF]"
            >
              Request New Link
            </Link>
            <Link
              to="/login"
              className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] px-5 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
            >
              Sign In
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  const submitError = resetMutation.error instanceof Error ? resetMutation.error.message : null;
  const isTokenRejectedOnSubmit =
    resetMutation.error instanceof ApiClientError &&
    resetMutation.error.code === 'INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN';

  return (
    <AuthLayout>
      <div>
        <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF] sm:mb-4 sm:h-11 sm:w-11">
          <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
          Choose a new password
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
          Create a strong new password for your BusinessFlow AI account.
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p>{submitError}</p>
            {isTokenRejectedOnSubmit && (
              <p>
                <Link
                  to="/forgot-password"
                  className="font-semibold text-[#0D9488] hover:underline dark:text-[#2DD4BF]"
                >
                  Request a new password reset link
                </Link>
              </p>
            )}
          </div>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-4 space-y-3.5 sm:mt-5 sm:space-y-4">
        <div>
          <label
            htmlFor="reset-new-password"
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            New Password
          </label>
          <div className="mt-1.5">
            <PasswordInput
              id="reset-new-password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              toggleLabelSubject="new password"
              hasError={Boolean(errors.password)}
              aria-describedby={
                errors.password ? 'reset-new-password-error' : 'reset-password-rules'
              }
              {...register('password')}
            />
          </div>
          {errors.password && (
            <p
              id="reset-new-password-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.password.message}
            </p>
          )}

          <PasswordRequirementsList
            id="reset-password-rules"
            password={passwordValue}
            className="mt-2 space-y-1 text-xs text-[#64748B] dark:text-[#CBD5E1]"
          />
        </div>

        <div>
          <label
            htmlFor="reset-confirm-password"
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Confirm New Password
          </label>
          <div className="mt-1.5">
            <PasswordInput
              id="reset-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              toggleLabelSubject="confirm new password"
              hasError={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword ? 'reset-confirm-password-error' : undefined
              }
              {...register('confirmPassword')}
            />
          </div>
          {errors.confirmPassword && (
            <p
              id="reset-confirm-password-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={resetMutation.isPending}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] dark:focus-visible:ring-offset-[#172337] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {resetMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Resetting password...</span>
            </>
          ) : (
            <span>Reset Password</span>
          )}
        </button>
      </form>

      <div className="mt-3.5 border-t border-slate-200 pt-3 text-center text-sm text-[#64748B] dark:border-slate-700/80 dark:text-[#CBD5E1] sm:mt-5 sm:pt-4">
        Remembered your password?{' '}
        <Link
          to="/login"
          className="font-semibold text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] rounded"
        >
          Sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
