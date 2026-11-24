import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarClock,
  CheckSquare,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquareMore,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { MobileNavDrawer } from '../../navigation/MobileNavDrawer';
import { ThemeToggle } from '../../theme/ThemeToggle';
import {
  WORKSPACE_NAV_ITEMS,
  isWorkspaceRouteActive,
  type WorkspaceNavIconKey,
} from '../navigation';

const NAV_ICON_MAP: Record<WorkspaceNavIconKey, LucideIcon> = {
  overview: LayoutDashboard,
  customers: Users,
  enquiries: MessageSquareMore,
  tasks: CheckSquare,
  followUps: CalendarClock,
  activity: History,
};

export function WorkspaceShellPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, logout } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const handleCloseMenu = useCallback(() => {
    setIsMobileMenuOpen(false);
  }, []);

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      navigate('/login', { replace: true });
    },
  });

  if (!session) {
    return null;
  }

  const { user, workspace } = session;

  const handleSignOut = () => {
    setIsMobileMenuOpen(false);
    logoutMutation.mutate();
  };

  return (
    <div className="min-h-screen bg-[#F0FDFA] text-[#102A43] dark:bg-[#0B1220] dark:text-[#F8FAFC] flex flex-col transition-colors">
      <header className="border-b border-slate-200 bg-[#FFFFFF] dark:border-slate-700/80 dark:bg-[#172337]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-3.5 sm:gap-6 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D9488] text-sm font-semibold text-white dark:bg-[#2DD4BF] dark:text-[#0B1220]">
              BF
            </span>
            <span className="truncate text-base font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC]">
              BusinessFlow AI
            </span>
          </div>

          <div className="hidden text-sm font-medium text-[#64748B] dark:text-[#CBD5E1] lg:block truncate max-w-xs">
            {workspace.name}
          </div>

          <div className="hidden items-center gap-3 md:flex shrink-0">
            <ThemeToggle />

            <button
              type="button"
              onClick={handleSignOut}
              disabled={logoutMutation.isPending}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-medium text-[#102A43] transition-colors hover:bg-[#F0FDFA] hover:border-[#0D9488]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:hover:border-[#2DD4BF]/60 dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {logoutMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{logoutMutation.isPending ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          </div>

          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={isMobileMenuOpen}
            aria-controls="workspace-mobile-nav"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] text-[#102A43] transition-colors hover:bg-[#F0FDFA] hover:border-[#0D9488]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] md:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-6 px-3 py-5 sm:px-6 sm:py-8 lg:gap-8 lg:px-8">
        <aside className="hidden md:flex md:w-56 lg:w-64 shrink-0 flex-col">
          <div className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-700/80 dark:bg-[#172337]">
            <div className="border-b border-slate-200 pb-3 dark:border-slate-700/80">
              <p className="truncate text-sm font-semibold text-[#102A43] dark:text-[#F8FAFC]">
                {workspace.name}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1] tabular-nums">
                {workspace.role} · {workspace.defaultCurrency}
              </p>
            </div>

            <nav aria-label="Workspace navigation" className="mt-3 space-y-1">
              {WORKSPACE_NAV_ITEMS.map((item) => {
                const Icon = NAV_ICON_MAP[item.icon];
                const isActive = isWorkspaceRouteActive(item, location.pathname);

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:focus-visible:ring-[#2DD4BF] ${
                      isActive
                        ? 'border-[#0D9488]/25 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]'
                        : 'border-transparent text-[#102A43] hover:bg-slate-100/80 dark:text-[#F8FAFC] dark:hover:bg-[#0F1A2B]/80'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <p className="mt-4 border-t border-slate-200 pt-3 text-xs leading-relaxed text-[#64748B] dark:border-slate-700/80 dark:text-[#CBD5E1] tabular-nums">
              Timezone: {workspace.timezone}
            </p>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          {logoutMutation.isError && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                aria-hidden="true"
              />
              <span>
                {logoutMutation.error instanceof Error
                  ? logoutMutation.error.message
                  : 'Unable to sign out right now. Please try again.'}
              </span>
            </div>
          )}

          <Outlet />
        </main>
      </div>

      <MobileNavDrawer
        id="workspace-mobile-nav"
        isOpen={isMobileMenuOpen}
        onClose={handleCloseMenu}
        title={workspace.name}
        subtitle={user.email}
        links={WORKSPACE_NAV_ITEMS}
        currentPath={location.pathname}
        returnFocusRef={menuButtonRef}
        footerAction={
          <button
            type="button"
            onClick={handleSignOut}
            disabled={logoutMutation.isPending}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#F0FDFA] hover:border-[#0D9488]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:hover:border-[#2DD4BF]/60 dark:focus-visible:ring-[#2DD4BF] disabled:opacity-60"
          >
            {logoutMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{logoutMutation.isPending ? 'Signing out...' : 'Sign Out'}</span>
          </button>
        }
      />
    </div>
  );
}
