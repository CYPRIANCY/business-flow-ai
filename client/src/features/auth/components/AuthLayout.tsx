import { Menu } from 'lucide-react';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MobileNavDrawer, type NavItem } from '../../navigation/MobileNavDrawer';
import { ThemeToggle } from '../../theme/ThemeToggle';

interface AuthLayoutProps {
  children: ReactNode;
}

const AUTH_NAV_LINKS: NavItem[] = [
  {
    label: 'Create Account',
    to: '/register',
    description: 'Set up a new agency workspace',
  },
  {
    label: 'Sign In',
    to: '/login',
    description: 'Access your existing workspace',
  },
  {
    label: 'Verify Email',
    to: '/verify-pending',
    description: 'Request a new verification link',
  },
];

export function AuthLayout({ children }: AuthLayoutProps) {
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const handleCloseMenu = useCallback(() => {
    setIsMobileMenuOpen(false);
  }, []);

  return (
    <div className="min-h-screen bg-[#F0FDFA] text-[#102A43] dark:bg-[#0B1220] dark:text-[#F8FAFC] flex flex-col justify-center transition-colors">
      <div className="mx-auto w-full max-w-6xl px-3 py-2 sm:px-6 sm:py-4 lg:px-8 lg:py-4">
        <header className="mb-2 flex items-center justify-between gap-3 sm:mb-2.5 lg:mb-3">
          <Link
            to="/register"
            className="flex min-w-0 items-center gap-2.5 text-[#102A43] dark:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:focus-visible:ring-[#2DD4BF] rounded-md"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D9488] text-xs font-semibold tracking-tight text-white dark:bg-[#2DD4BF] dark:text-[#0B1220] md:hidden">
              BF
            </span>
            <span
              className="hidden h-2 w-2 shrink-0 rounded-full bg-[#0D9488] dark:bg-[#2DD4BF] md:inline-block"
              aria-hidden="true"
            />
            <span className="truncate text-sm font-semibold tracking-tight md:text-xs md:font-medium md:text-[#64748B] md:dark:text-[#CBD5E1]">
              BusinessFlow AI
            </span>
          </Link>

          <nav
            aria-label="Desktop authentication navigation"
            className="hidden items-center gap-2 md:flex"
          >
            <Link
              to="/register"
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:focus-visible:ring-[#2DD4BF] ${
                location.pathname === '/register'
                  ? 'bg-[#FFFFFF] text-[#0D9488] border border-[#0D9488]/25 dark:bg-[#172337] dark:text-[#2DD4BF] dark:border-[#2DD4BF]/35'
                  : 'text-[#64748B] hover:text-[#102A43] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC]'
              }`}
            >
              Register
            </Link>
            <Link
              to="/login"
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:focus-visible:ring-[#2DD4BF] ${
                location.pathname === '/login'
                  ? 'bg-[#FFFFFF] text-[#0D9488] border border-[#0D9488]/25 dark:bg-[#172337] dark:text-[#2DD4BF] dark:border-[#2DD4BF]/35'
                  : 'text-[#64748B] hover:text-[#102A43] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC]'
              }`}
            >
              Log In
            </Link>
            <Link
              to="/verify-pending"
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:focus-visible:ring-[#2DD4BF] ${
                location.pathname === '/verify-pending'
                  ? 'bg-[#FFFFFF] text-[#0D9488] border border-[#0D9488]/25 dark:bg-[#172337] dark:text-[#2DD4BF] dark:border-[#2DD4BF]/35'
                  : 'text-[#64748B] hover:text-[#102A43] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC]'
              }`}
            >
              Verification
            </Link>
            <ThemeToggle className="ml-1" />
          </nav>

          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={isMobileMenuOpen}
            aria-controls="auth-mobile-nav"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] text-[#102A43] transition-colors hover:bg-[#F0FDFA] hover:border-[#0D9488]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-700 dark:bg-[#172337] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] md:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="mx-auto grid w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-[#FFFFFF] dark:border-slate-700/80 dark:bg-[#172337] lg:max-w-none lg:grid-cols-12">
          <aside className="flex flex-col justify-between border-b border-transparent bg-[#102A43] px-4 py-2 text-white dark:border-slate-700/70 dark:bg-[#111D30] sm:px-8 sm:py-4 lg:col-span-5 lg:border-b-0 lg:border-r lg:border-transparent lg:p-7 lg:dark:border-slate-700/70">
            <div>
              <Link
                to="/register"
                className="hidden items-center gap-3 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF] rounded-md md:inline-flex"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0D9488] text-sm font-semibold tracking-tight text-white dark:bg-[#2DD4BF] dark:text-[#0B1220]">
                  BF
                </span>
                <span className="text-lg font-semibold tracking-tight whitespace-nowrap">
                  BusinessFlow AI
                </span>
              </Link>

              <h2 className="text-sm font-semibold leading-snug tracking-tight text-white sm:text-xl md:mt-3 lg:mt-5 lg:text-2xl">
                Client operations built for modern agencies.
              </h2>
              <p className="hidden text-[#CBD5E1] sm:mt-1.5 sm:block sm:text-sm sm:leading-relaxed">
                Keep customer records, client enquiries, team tasks, and daily follow-ups
                organized in one reliable workspace.
              </p>

              <div className="mt-5 hidden space-y-3 border-t border-white/15 pt-4 lg:block">
                <div>
                  <p className="text-sm font-medium text-white">01. Dedicated Agency Workspace</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                    Your contacts, enquiries, and activity history stay scoped strictly to your
                    business.
                  </p>
                </div>
                <div className="border-t border-white/10 pt-3">
                  <p className="text-sm font-medium text-white">02. Multi-Currency Ready</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                    Configured for NGN and Africa/Lagos by default, with support for USD, GBP, EUR,
                    and regional currencies.
                  </p>
                </div>
                <div className="border-t border-white/10 pt-3">
                  <p className="text-sm font-medium text-white">03. Verified Account Security</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                    Protected with email verification and HTTP-only signed sessions.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 hidden border-t border-white/15 pt-4 text-xs text-[#CBD5E1] lg:flex lg:items-center lg:gap-2">
              <span>BusinessFlow AI</span>
              <span aria-hidden="true">·</span>
              <span>Agency CRM &amp; Operations</span>
            </div>
          </aside>

          <main className="flex min-w-0 flex-col justify-center px-4 py-3 sm:px-8 sm:py-5 md:px-10 md:py-6 lg:col-span-7 lg:px-10 lg:py-7">
            <div className="mx-auto w-full max-w-md min-w-0">{children}</div>
          </main>
        </div>
      </div>

      <MobileNavDrawer
        id="auth-mobile-nav"
        isOpen={isMobileMenuOpen}
        onClose={handleCloseMenu}
        title="BusinessFlow AI"
        subtitle="Account & Workspace Access"
        links={AUTH_NAV_LINKS}
        currentPath={location.pathname}
        returnFocusRef={menuButtonRef}
      />
    </div>
  );
}
