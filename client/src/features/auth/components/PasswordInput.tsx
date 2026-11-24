import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState, type InputHTMLAttributes } from 'react';

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  hasError?: boolean;
  toggleLabelSubject?: string;
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ id, hasError = false, toggleLabelSubject = 'password', className = '', ...props }, ref) => {
    const [visible, setVisible] = useState(false);

    return (
      <div className="relative">
        <input
          {...props}
          id={id}
          ref={ref}
          type={visible ? 'text' : 'password'}
          aria-invalid={hasError || undefined}
          className={`block h-11 w-full rounded-lg border bg-[#FFFFFF] px-3.5 pr-11 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 ${
            hasError
              ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
              : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
          } ${className}`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${toggleLabelSubject}` : `Show ${toggleLabelSubject}`}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-[#64748B] hover:text-[#102A43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC] dark:focus-visible:ring-[#2DD4BF]"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    );
  }
);

PasswordInput.displayName = 'PasswordInput';
