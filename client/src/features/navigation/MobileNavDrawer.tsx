import { X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../theme/ThemeToggle';

import { isWorkspaceRouteActive } from '../workspace/navigation';

export interface NavItem {
  label: string;
  to: string;
  description?: string;
  exact?: boolean;
}

interface MobileNavDrawerProps {
  id?: string;
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  links: NavItem[];
  currentPath: string;
  returnFocusRef?: RefObject<HTMLButtonElement | null>;
  footerAction?: ReactNode;
}

const DRAWER_CLOSE_DURATION_MS = 220;

export function MobileNavDrawer({
  id = 'mobile-nav-drawer',
  isOpen,
  onClose,
  title,
  subtitle,
  links,
  currentPath,
  returnFocusRef,
  footerAction,
}: MobileNavDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const [isRendered, setIsRendered] = useState(isOpen);
  const [isEntered, setIsEntered] = useState(isOpen);

  // Synchronously ensure the drawer mounts before commit when opening
  if (isOpen && !isRendered) {
    setIsRendered(true);
  }

  // Coordinate smooth enter/exit transitions and unmount once closing completes
  useEffect(() => {
    if (isOpen) {
      const frameId = window.requestAnimationFrame(() => {
        setIsEntered(true);
      });
      return () => {
        window.cancelAnimationFrame(frameId);
      };
    }

    setIsEntered(false);
    if (!isRendered) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setIsRendered(false);
    }, DRAWER_CLOSE_DURATION_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isOpen, isRendered]);

  // Lock background scrolling when modal drawer is open
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  // Handle Escape key and focus transfer/restoration
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      closeButtonRef.current?.focus();

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }

    return undefined;
  }, [isOpen, onClose, returnFocusRef]);

  // Automatically close mobile drawer when crossing into desktop breakpoint (>= 768px)
  useEffect(() => {
    if (!isOpen || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(min-width: 768px)');
    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        onClose();
      }
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleMediaChange);
      return () => mediaQuery.removeEventListener('change', handleMediaChange);
    }

    return undefined;
  }, [isOpen, onClose]);

  if (!isRendered) {
    return null;
  }

  return (
    <div
      id={id}
      aria-hidden={!isOpen}
      style={{
        visibility: isOpen ? 'visible' : 'hidden',
        transition: `visibility ${DRAWER_CLOSE_DURATION_MS}ms ease`,
      }}
      className={`fixed inset-0 z-50 overflow-clip md:hidden ${
        isOpen ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <div
        data-testid="mobile-nav-backdrop"
        onClick={onClose}
        className={`fixed inset-0 bg-[#102A43]/55 backdrop-blur-[1px] transition-opacity duration-200 ease-out dark:bg-black/70 ${
          isEntered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        className={`relative ml-auto flex h-full w-full max-w-[20rem] flex-col justify-between border-l border-slate-200 bg-[#FFFFFF] text-[#102A43] shadow-xl transition-transform duration-200 ease-out dark:border-slate-700/80 dark:bg-[#172337] dark:text-[#F8FAFC] ${
          isEntered ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex flex-col overflow-y-auto p-5">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-700/80">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D9488] text-sm font-semibold text-white dark:bg-[#2DD4BF] dark:text-[#0B1220]">
                BF
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#102A43] dark:text-[#F8FAFC]">
                  {title}
                </p>
                {subtitle && (
                  <p className="truncate text-xs text-[#64748B] dark:text-[#CBD5E1]">{subtitle}</p>
                )}
              </div>
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-[#FFFFFF] text-[#102A43] transition-colors hover:bg-[#F0FDFA] hover:border-[#0D9488]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav aria-label="Mobile navigation links" className="mt-5 space-y-1.5">
            {links.map((item) => {
              const isActive = isWorkspaceRouteActive(item, currentPath);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex flex-col rounded-lg px-3.5 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:focus-visible:ring-[#2DD4BF] ${
                    isActive
                      ? 'border border-[#0D9488]/30 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]'
                      : 'border border-transparent text-[#102A43] hover:bg-slate-100/80 dark:text-[#F8FAFC] dark:hover:bg-[#0F1A2B]/80'
                  }`}
                >
                  <span className="text-sm font-semibold">{item.label}</span>
                  {item.description && (
                    <span className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                      {item.description}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-200 p-5 dark:border-slate-700/80">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F0FDFA]/60 px-3.5 py-2.5 dark:border-slate-700/80 dark:bg-[#0B1220]/70">
            <span className="text-xs font-semibold text-[#102A43] dark:text-[#F8FAFC]">
              Theme
            </span>
            <ThemeToggle />
          </div>

          {footerAction}
        </div>
      </div>
    </div>
  );
}
