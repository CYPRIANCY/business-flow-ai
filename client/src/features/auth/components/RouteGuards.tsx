import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isCheckingAuth, isAuthenticated } = useAuth();
  const location = useLocation();

  if (isCheckingAuth) {
    return (
      <div
        role="status"
        className="flex min-h-screen flex-col items-center justify-center bg-[#F0FDFA] px-4 text-[#102A43] dark:bg-[#0B1220] dark:text-[#F8FAFC]"
      >
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-[#FFFFFF] px-6 py-4 dark:border-slate-700/80 dark:bg-[#172337]">
          <Loader2
            className="h-5 w-5 animate-spin text-[#0D9488] dark:text-[#2DD4BF]"
            aria-hidden="true"
          />
          <span className="text-sm font-medium">Checking your workspace session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <>{children}</>;
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { isCheckingAuth, isAuthenticated } = useAuth();

  if (!isCheckingAuth && isAuthenticated) {
    return <Navigate to="/workspace" replace />;
  }

  return <>{children}</>;
}

export function HomeRedirect() {
  const { isCheckingAuth, isAuthenticated } = useAuth();

  if (!isCheckingAuth && isAuthenticated) {
    return <Navigate to="/workspace" replace />;
  }

  return <Navigate to="/register" replace />;
}
