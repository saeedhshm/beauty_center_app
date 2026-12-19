import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { loginAdmin, logoutAdmin, restoreAdminSession } from '../api/client';
import { currentRefreshToken, onSessionChange } from './session-store';
import { AuthContext, type AuthState } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>(() => currentRefreshToken()
    ? { status: 'loading', user: null }
    : { status: 'anonymous', user: null });

  useEffect(() => {
    const unsubscribe = onSessionChange((user, change) => {
      if (change !== 'refresh') queryClient.clear();
      setState(user ? { status: 'authenticated', user } : { status: 'anonymous', user: null });
    });
    if (currentRefreshToken()) {
      void restoreAdminSession().catch(() => { /* Refresh already published the session change. */ });
    }
    return unsubscribe;
  }, [queryClient]);

  const login = async (phone: string, password: string) => {
    await loginAdmin(phone, password);
  };

  return <AuthContext value={{ ...state, login, logout: logoutAdmin }}>{children}</AuthContext>;
}
