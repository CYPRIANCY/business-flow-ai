import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { registerAccount } from '../../../api/auth.api';
import { ApiClientError } from '../../../api/client';
import {
  registerFormSchema,
  type RegisterFormValues,
} from '../auth.schemas';
import { AuthLayout } from '../components/AuthLayout';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordRequirementsList } from '../components/PasswordRequirementsList';

export function RegisterPage() {
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      name: '',
      businessName: '',
      email: '',
      password: '',
    },
  });

  const passwordValue = watch('password') ?? '';

  const registerMutation = useMutation({
    mutationFn: registerAccount,
    onSuccess: (data, variables) => {
      navigate('/verify-pending', {
        replace: true,
        state: {
          email: variables.email,
          message: data.message,
          fromRegistration: true,
        },
      });
    },
    onError: (error) => {
      if (error instanceof ApiClientError && error.details) {
        const fieldMap: Array<keyof RegisterFormValues> = [
          'name',
          'email',
          'password',
          'businessName',
        ];
        for (const field of fieldMap) {
          const messages = error.details[field];
          if (messages && messages.length > 0) {
            setError(field, { type: 'server', message: messages[0] });
          }
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    const trimmedBusiness = values.businessName?.trim();
    registerMutation.mutate({
      name: values.name.trim(),
      email: values.email.trim().toLowerCase(),
      password: values.password,
      ...(trimmedBusiness ? { businessName: trimmedBusiness } : {}),
    });
  });

  const topLevelError =
    registerMutation.error instanceof Error ? registerMutation.error.message : null;

  return (
    <AuthLayout>
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] sm:text-2xl">
          Create your agency workspace
        </h1>
        <p className="hidden text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1] sm:mt-1.5 sm:block">
          Get started with BusinessFlow AI to manage customers, enquiries, tasks, and follow-ups.
        </p>
      </div>

      {topLevelError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
            aria-hidden="true"
          />
          <span>{topLevelError}</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-3.5 space-y-2.5 sm:mt-5 sm:space-y-4">
        <div>
          <label
            htmlFor="register-name"
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Full name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            placeholder="Adaeze Okafor"
            aria-invalid={Boolean(errors.name) || undefined}
            aria-describedby={errors.name ? 'register-name-error' : undefined}
            {...register('name')}
            className={`mt-1 block h-11 w-full rounded-lg border bg-[#FFFFFF] px-3.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 sm:mt-1.5 ${
              errors.name
                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
            }`}
          />
          {errors.name && (
            <p
              id="register-name-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.name.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor="register-business-name"
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Business or agency name
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <input
            id="register-business-name"
            type="text"
            autoComplete="organization"
            placeholder="Lagos Pulse Studio"
            aria-invalid={Boolean(errors.businessName) || undefined}
            aria-describedby={
              errors.businessName
                ? 'register-business-name-error'
                : 'register-business-name-hint'
            }
            {...register('businessName')}
            className={`mt-1 block h-11 w-full rounded-lg border bg-[#FFFFFF] px-3.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 sm:mt-1.5 ${
              errors.businessName
                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
            }`}
          />
          {errors.businessName ? (
            <p
              id="register-business-name-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.businessName.message}
            </p>
          ) : (
            <p
              id="register-business-name-hint"
              className="mt-1 text-xs text-[#64748B] dark:text-[#CBD5E1] sm:mt-1.5"
            >
              Defaults to your full name if left blank.
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="register-email"
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Work email address
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="adaeze@lagospulse.ng"
            aria-invalid={Boolean(errors.email) || undefined}
            aria-describedby={errors.email ? 'register-email-error' : undefined}
            {...register('email')}
            className={`mt-1 block h-11 w-full rounded-lg border bg-[#FFFFFF] px-3.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 sm:mt-1.5 ${
              errors.email
                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
            }`}
          />
          {errors.email && (
            <p
              id="register-email-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="register-password"
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Password
          </label>
          <div className="mt-1 sm:mt-1.5">
            <PasswordInput
              id="register-password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              hasError={Boolean(errors.password)}
              aria-describedby={
                errors.password ? 'register-password-error' : 'register-password-rules'
              }
              {...register('password')}
            />
          </div>
          {errors.password && (
            <p
              id="register-password-error"
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.password.message}
            </p>
          )}

          <PasswordRequirementsList
            id="register-password-rules"
            password={passwordValue}
            className="mt-1.5 space-y-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1] sm:mt-2.5 sm:space-y-1"
          />
        </div>

        <button
          type="submit"
          disabled={registerMutation.isPending}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] dark:focus-visible:ring-offset-[#172337] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {registerMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Creating account...</span>
            </>
          ) : (
            <span>Create Account</span>
          )}
        </button>
      </form>

      <div className="mt-3.5 border-t border-slate-200 pt-3 text-center text-sm text-[#64748B] dark:border-slate-700/80 dark:text-[#CBD5E1] sm:mt-5 sm:pt-4">
        Already have an account?{' '}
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
