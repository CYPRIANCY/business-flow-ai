import { Check } from 'lucide-react';
import { evaluatePasswordPolicy } from '../auth.schemas';

interface PasswordRequirementsListProps {
  id: string;
  password: string;
  className?: string;
}

export function PasswordRequirementsList({
  id,
  password,
  className = 'mt-2 space-y-1 text-xs text-[#64748B] dark:text-[#CBD5E1]',
}: PasswordRequirementsListProps) {
  const policy = evaluatePasswordPolicy(password);

  return (
    <ul id={id} className={className} aria-label="Password requirements">
      <li className="flex items-center gap-2">
        <Check
          className={`h-3.5 w-3.5 shrink-0 ${
            policy.hasMinLength
              ? 'text-[#0D9488] dark:text-[#2DD4BF]'
              : 'text-slate-300 dark:text-slate-600'
          }`}
          aria-hidden="true"
        />
        <span
          className={policy.hasMinLength ? 'text-[#102A43] dark:text-[#F8FAFC]' : undefined}
        >
          At least 8 characters
        </span>
      </li>
      <li className="flex items-center gap-2">
        <Check
          className={`h-3.5 w-3.5 shrink-0 ${
            policy.hasLetter && policy.hasNumber
              ? 'text-[#0D9488] dark:text-[#2DD4BF]'
              : 'text-slate-300 dark:text-slate-600'
          }`}
          aria-hidden="true"
        />
        <span
          className={
            policy.hasLetter && policy.hasNumber
              ? 'text-[#102A43] dark:text-[#F8FAFC]'
              : undefined
          }
        >
          At least one letter and one number
        </span>
      </li>
      <li className="flex items-center gap-2">
        <Check
          className={`h-3.5 w-3.5 shrink-0 ${
            password.length > 0 && policy.withinMaxBytes
              ? 'text-[#0D9488] dark:text-[#2DD4BF]'
              : policy.withinMaxBytes
                ? 'text-slate-300 dark:text-slate-600'
                : 'text-red-600 dark:text-red-400'
          }`}
          aria-hidden="true"
        />
        <span
          className={
            !policy.withinMaxBytes ? 'font-medium text-red-600 dark:text-red-300' : undefined
          }
        >
          72 UTF-8 bytes or fewer
        </span>
      </li>
    </ul>
  );
}
