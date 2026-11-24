import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyEmailToken } from '../../../api/auth.api';
import { formatDateTimeInTimezone } from '../../../utils/formatters';
import { AuthLayout } from '../components/AuthLayout';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';
  const hasPlausibleToken = token.length >= 16 && token.length <= 256;

  const verifyQuery = useQuery({
    queryKey: ['auth', 'verify-email', token],
    queryFn: () => verifyEmailToken(token),
    enabled: hasPlausibleToken,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  if (!hasPlausibleToken) {
    return (
      <AuthLayout>
        <div className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
            Verification link is invalid
          </h1>
          <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
            This verification link is incomplete or invalid. Request a new link to complete your
            registration.
          </p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Link
              to="/verify-pending"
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

  if (verifyQuery.isPending) {
    return (
      <AuthLayout>
        <div role="status" className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
            Verifying your email address
          </h1>
          <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
            Please wait a moment while we confirm your verification link.
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (verifyQuery.isError || !verifyQuery.data?.verified) {
    const errorMessage =
      verifyQuery.error instanceof Error
        ? verifyQuery.error.message
        : 'Verification link is invalid, expired, or has already been used.';

    return (
      <AuthLayout>
        <div role="alert" className="space-y-4">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
            Unable to verify email
          </h1>
          <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">{errorMessage}</p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Link
              to="/verify-pending"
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

  return (
    <AuthLayout>
      <div className="space-y-4">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
          Email verified successfully
        </h1>
        <p className="text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
          Your email address has been confirmed and your BusinessFlow AI workspace is ready.
        </p>

        <div className="border-t border-slate-200 pt-4 text-xs text-[#64748B] dark:border-slate-700/80 dark:text-[#CBD5E1] tabular-nums">
          Verified at {formatDateTimeInTimezone(verifyQuery.data.emailVerifiedAt)}
        </div>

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
