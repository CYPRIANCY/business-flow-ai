import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeContext';

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#102A43] transition-colors hover:bg-[#F0FDFA] hover:border-[#0D9488]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F0FDFA] dark:border-slate-700 dark:bg-[#172337] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:hover:border-[#2DD4BF]/60 dark:focus-visible:ring-[#2DD4BF] dark:focus-visible:ring-offset-[#0B1220] whitespace-nowrap shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
      )}
      <span>{isDark ? 'Light' : 'Dark'}</span>
    </button>
  );
}
