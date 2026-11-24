import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { resendVerificationEmail } from '../../../api/auth.api';
import {
  resendVerificationFormSchema,
  type ResendVerificationFormValues,
} from '../auth.schemas';
import { AuthLayout } from '../components/AuthLayout';

interface VerifyPendingState {
  email?: string;
  message?: string;
  fromRegistration?: boolean;
}

export function VerifyPendingPage() {
  const location = useLocation();
  const state = (location.state as VerifyPendingState | null) ?? null;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResendVerificationFormValues>({
    resolver: zodResolver(resendVerificationFormSchema),
    defaultValues: {
      email: state?.email ?? '',
    },
  });

  const resendMutation = useMutation({
    mutationFn: resendVerificationEmail,
  });

  const onSubmit = handleSubmit((values) => {
    resendMutation.mutate({
      email: values.email.trim().toLowerCase(),
    });
  });

  const errorMessage =
    resendMutation.error instanceof Error ? resendMutation.error.message : null;

  return (
    <AuthLayout>
      <div>
        <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF] sm:mb-4 sm:h-11 sm:w-11">
          <Mail className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
          {state?.fromRegistration ? 'Check your email' : 'Verify your email address'}
        </h1>
        <p className="mt-1 text-sm leading-snug text-[#64748B] dark:text-[#CBD5E1] sm:mt-1.5 sm:leading-relaxed">
          {state?.message ||
            'You must verify your email address before signing in to your BusinessFlow AI workspace.'}
        </p>
      </div>

      {resendMutation.isSuccess && (
        <div
          role="status"
          className="mt-4 flex items-start gap-3 rounded-lg border border-[#0D9488]/30 bg-[#F0FDFA] px-4 py-3 text-sm text-[#102A43] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#F8FAFC]"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488] dark:text-[#2DD4BF]"
            aria-hidden="true"
          />
          <span>{resendMutation.data.message}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      )}

      <form
        onSubmit={onSubmit}
        noValidate
        className="mt-3.5 space-y-3 border-t border-slate-200 pt-3.5 dark:border-slate-700/80 sm:mt-5 sm:space-y-4 sm:pt-5"
      >
        <div>
          <label
            htmlFor="resend-email"
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Request a new verification link
          </label>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#CBD5E1]">
            Enter your email address below if you did not receive instructions or your link expired.
          </p>
          <input
            id="resend-email"
            type="email"
            autoComplete="email"
            placeholder="adaeze@lagospulse.ng"
            aria-invalid={Boolean(errors.email) || undefined}
            aria-describedby={errors.email ? 'resend-email-error' : undefined}
            {...register('email')}
            className={`mt-2 block h-11 w-full rounded-lg border bg-[#FFFFFF] px-3.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 ${
              errors.email
                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
            }`}
          />
          {errors.email && (
            <p
              id="resend-email-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.email.message}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={resendMutation.isPending}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] dark:focus-visible:ring-offset-[#172337] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {resendMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Sending request...</span>
            </>
          ) : (
            <span>Resend Verification Email</span>
          )}
        </button>
      </form>

      <div className="mt-3.5 flex flex-col gap-1.5 border-t border-slate-200 pt-3 text-sm dark:border-slate-700/80 sm:mt-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:pt-4">
        <Link
          to="/login"
          className="font-semibold text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] rounded"
        >
          Back to Sign In
        </Link>
        <Link
          to="/register"
          className="font-medium text-[#64748B] hover:text-[#102A43] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC] dark:focus-visible:ring-[#2DD4BF] rounded"
        >
          Create another account
        </Link>
      </div>
    </AuthLayout>
  );
}
