import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { normalizeApiError } from '../services/apiClient';
import * as authService from '../services/authService';
import { AuthUser, Permission } from '../types/api';

interface AuthContextValue {
  user: AuthUser | null;
  permissions: Permission[];
  isLoading: boolean;
  sessionError: string | null;
  hasPermission: (perm: Permission) => boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setSessionError(null);
    try {
      const session = await authService.fetchMe();
      setUser(session.user);
      setPermissions(session.permissions);
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.status === 401 || normalized.status === 403) {
        setUser(null);
        setPermissions([]);
      } else {
        // Temporary network/5xx outage: preserve UI shell state and expose retry
        setSessionError(normalized.message);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const signIn = useCallback(async (email: string, password: string) => {
    setSessionError(null);
    const session = await authService.login(email, password);
    setUser(session.user);
    setPermissions(session.permissions);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setPermissions([]);
      setSessionError(null);
    }
  }, []);

  const hasPermission = useCallback(
    (perm: Permission) => permissions.includes(perm),
    [permissions],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        isLoading,
        sessionError,
        hasPermission,
        signIn,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
