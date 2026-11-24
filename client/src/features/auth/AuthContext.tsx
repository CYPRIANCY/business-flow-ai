import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';
import { getCurrentSession, logoutAccount } from '../../api/auth.api';
import { setUnauthorizedSessionHandler } from '../../api/client';
import { crmKeys } from '../../api/queryKeys';
import type { AuthSessionData } from '../../types/auth';

export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const;

interface AuthContextValue {
  session: AuthSessionData | null;
  isCheckingAuth: boolean;
  isAuthenticated: boolean;
  setAuthenticatedSession: (data: AuthSessionData) => void;
  clearClientSession: () => void;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const isHandlingExpiryRef = useRef(false);

  const sessionQuery = useQuery<AuthSessionData | null>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: async () => {
      try {
        return await getCurrentSession();
      } catch {
        return null;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const session = sessionQuery.data ?? null;
  const sessionRef = useRef<AuthSessionData | null>(session);
  sessionRef.current = session;

  useEffect(() => {
    if (session) {
      isHandlingExpiryRef.current = false;
      return;
    }
    if (!sessionQuery.isPending) {
      queryClient.removeQueries({ queryKey: crmKeys.all });
    }
  }, [session, sessionQuery.isPending, queryClient]);

  useEffect(() => {
    return setUnauthorizedSessionHandler(() => {
      if (isHandlingExpiryRef.current || !sessionRef.current) {
        return;
      }
      isHandlingExpiryRef.current = true;
      sessionRef.current = null;
      void queryClient.cancelQueries({ queryKey: crmKeys.all });
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
      queryClient.removeQueries({ queryKey: crmKeys.all });
    });
  }, [queryClient]);

  const setAuthenticatedSession = useCallback(
    (data: AuthSessionData) => {
      isHandlingExpiryRef.current = false;
      sessionRef.current = data;
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, data);
    },
    [queryClient]
  );

  const clearClientSession = useCallback(() => {
    isHandlingExpiryRef.current = false;
    sessionRef.current = null;
    void queryClient.cancelQueries({ queryKey: AUTH_ME_QUERY_KEY });
    void queryClient.cancelQueries({ queryKey: crmKeys.all });
    queryClient.removeQueries({ queryKey: crmKeys.all });
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
  }, [queryClient]);

  const refreshSession = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
  }, [queryClient]);

  const logout = useCallback(async () => {
    await logoutAccount();
    clearClientSession();
  }, [clearClientSession]);

  return (
    <AuthContext.Provider
      value={{
        session,
        isCheckingAuth: sessionQuery.isPending,
        isAuthenticated: Boolean(session),
        setAuthenticatedSession,
        clearClientSession,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
