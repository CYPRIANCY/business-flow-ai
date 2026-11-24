import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { loginAccount, resendVerificationEmail } from '../../../api/auth.api';
import { ApiClientError } from '../../../api/client';
import { useAuth } from '../AuthContext';
import { loginFormSchema, type LoginFormValues } from '../auth.schemas';
import { AuthLayout } from '../components/AuthLayout';
import { PasswordInput } from '../components/PasswordInput';

interface LocationState {
  from?: { pathname?: string };
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuthenticatedSession } = useAuth();

  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const resendMutation = useMutation({
    mutationFn: resendVerificationEmail,
  });

  const loginMutation = useMutation({
    mutationFn: loginAccount,
    onSuccess: (data) => {
      setAuthenticatedSession(data);
      const state = location.state as LocationState | null;
      const target =
        state?.from?.pathname && state.from.pathname !== '/login'
          ? state.from.pathname
          : '/workspace';
      navigate(target, { replace: true });
    },
    onError: (error) => {
      resendMutation.reset();
      if (error instanceof ApiClientError && error.details) {
        for (const field of ['email', 'password'] as const) {
          const messages = error.details[field];
          if (messages && messages.length > 0) {
            setError(field, { type: 'server', message: messages[0] });
          }
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    loginMutation.mutate({
      email: values.email.trim().toLowerCase(),
      password: values.password,
    });
  });

  const isEmailNotVerified =
    loginMutation.error instanceof ApiClientError &&
    loginMutation.error.code === 'EMAIL_NOT_VERIFIED';

  const errorMessage =
    loginMutation.error instanceof Error ? loginMutation.error.message : null;

  const handleResendFromLogin = () => {
    const email = getValues('email').trim().toLowerCase();
    if (!email) return;
    resendMutation.mutate({ email });
  };

  return (
    <AuthLayout>
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
          Sign in to your workspace
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
          Enter your email and password to access your agency workspace.
        </p>
      </div>

      {isEmailNotVerified ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-400/40 dark:bg-amber-950/45 dark:text-amber-100"
        >
          <div className="flex items-start gap-3">
            <MailCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Email verification required</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                {errorMessage || 'Please verify your email address before signing in.'}
              </p>

              <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <button
                  type="button"
                  onClick={handleResendFromLogin}
                  disabled={resendMutation.isPending}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#0D9488] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] sm:h-9 sm:w-auto disabled:opacity-60"
                >
                  {resendMutation.isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <span>Resend verification email</span>
                  )}
                </button>
                <Link
                  to="/verify-pending"
                  state={{ email: getValues('email').trim().toLowerCase() }}
                  className="text-center text-xs font-semibold text-[#0D9488] hover:underline dark:text-[#2DD4BF] sm:text-left"
                >
                  Open verification help
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : (
        errorMessage && (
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
        )
      )}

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

      {resendMutation.isError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
            aria-hidden="true"
          />
          <span>
            {resendMutation.error instanceof Error
              ? resendMutation.error.message
              : 'Unable to process your verification request.'}
          </span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-4 space-y-3.5 sm:mt-5 sm:space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Work email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="adaeze@lagospulse.ng"
            aria-invalid={Boolean(errors.email) || undefined}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            {...register('email')}
            className={`mt-1.5 block h-11 w-full rounded-lg border bg-[#FFFFFF] px-3.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 ${
              errors.email
                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
            }`}
          />
          {errors.email && (
            <p
              id="login-email-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Password
          </label>
          <div className="mt-1.5">
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder="Enter your password"
              hasError={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              {...register('password')}
            />
          </div>
          {errors.password && (
            <p
              id="login-password-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.password.message}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={loginMutation.isPending}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] dark:focus-visible:ring-offset-[#172337] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loginMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Signing in...</span>
            </>
          ) : (
            <span>Sign In</span>
          )}
        </button>

        <div className="pt-0.5 text-center">
          <Link
            to="/forgot-password"
            className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] rounded"
          >
            Forgot password?
          </Link>
        </div>
      </form>

      <div className="mt-3.5 flex flex-col gap-1.5 border-t border-slate-200 pt-3 text-center text-sm text-[#64748B] dark:border-slate-700/80 dark:text-[#CBD5E1] sm:mt-5 sm:gap-2 sm:pt-4">
        <p>
          Don&apos;t have an account yet?{' '}
          <Link
            to="/register"
            className="font-semibold text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] rounded"
          >
            Create an account
          </Link>
        </p>
        <p className="text-xs text-[#64748B] dark:text-[#CBD5E1]">
          Need another verification link?{' '}
          <Link
            to="/verify-pending"
            className="font-medium text-[#0D9488] hover:text-[#0F766E] hover:underline dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4]"
          >
            Resend verification email
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
