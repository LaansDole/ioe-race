import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, UNAUTHENTICATED_EVENT } from './client';

export type AuthStatus = 'loading' | 'setup' | 'anon' | 'authed';

export interface AuthValue {
  status: AuthStatus;
  name: string | null;
  setup(name: string, password: string): Promise<void>;
  login(password: string): Promise<void>;
  logout(): Promise<void>;
}

interface Me {
  setupRequired: boolean;
  authenticated: boolean;
  name: string | null;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ status: AuthStatus; name: string | null }>({ status: 'loading', name: null });

  useEffect(() => {
    let live = true;
    api.get<Me>('/api/auth/me').then(
      (me) => {
        if (live) setState({ status: me.authenticated ? 'authed' : me.setupRequired ? 'setup' : 'anon', name: me.name });
      },
      // Server unreachable: show the login form; signing in reports the network error.
      () => {
        if (live) setState({ status: 'anon', name: null });
      },
    );
    const expire = () => setState({ status: 'anon', name: null });
    window.addEventListener(UNAUTHENTICATED_EVENT, expire);
    return () => {
      live = false;
      window.removeEventListener(UNAUTHENTICATED_EVENT, expire);
    };
  }, []);

  const setup = useCallback(async (name: string, password: string) => {
    const res = await api.post<{ name: string }>('/api/auth/setup', { name, password });
    setState({ status: 'authed', name: res.name });
  }, []);

  const login = useCallback(async (password: string) => {
    const res = await api.post<{ name: string }>('/api/auth/login', { password });
    setState({ status: 'authed', name: res.name });
  }, []);

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout');
    setState({ status: 'anon', name: null });
  }, []);

  const value = useMemo(() => ({ ...state, setup, login, logout }), [state, setup, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return null;
  if (status !== 'authed') return <Navigate to="/teacher/login" replace state={{ from: location.pathname }} />;
  return children;
}
