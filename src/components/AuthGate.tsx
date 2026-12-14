import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { isTauriRuntime } from '../utils/desktopPreferences';

export type Role = 'owner' | 'admin' | 'editor' | 'viewer';

export interface AuthUser {
  userId: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  email: string;
  role: Role;
  isPlatformAdmin: boolean;
}

const AuthContext = createContext<AuthUser | null>(null);

const LOCAL_DESKTOP_USER: AuthUser = {
  userId: 'desktop-local-owner',
  tenantId: 'desktop-local',
  tenantSlug: 'desktop-local',
  tenantName: 'Local Desktop',
  email: 'local@desktop',
  role: 'owner',
  isPlatformAdmin: true,
};

export function useAuth(): AuthUser | null {
  return useContext(AuthContext);
}

export function AuthGate({
  children,
  publicPage,
}: {
  children: ReactNode;
  publicPage?: ReactNode;
}) {
  const desktop = isTauriRuntime();
  const isDevLocal =
    !desktop &&
    typeof window !== 'undefined' &&
    (['127.0.0.1', 'localhost'].includes(window.location.hostname) || import.meta.env.DEV) &&
    sessionStorage.getItem('docuverse_dev_logged_out') !== '1';
  const autoLocalUser = desktop || isDevLocal;
  const [user, setUser] = useState<AuthUser | null>(autoLocalUser ? LOCAL_DESKTOP_USER : null);
  const [showLogin, setShowLogin] = useState(false);
  const [loading, setLoading] = useState(!autoLocalUser);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    if (desktop || isDevLocal) {
      setUser(LOCAL_DESKTOP_USER);
      setLoading(false);
      return;
    }
    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) {
        const payload = (await response.json()) as { user?: AuthUser };
        setUser(payload.user ?? null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [desktop]);

  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const payload = (await response.json()) as { user?: AuthUser; error?: string };
      if (!response.ok || !payload.user) {
        throw new Error(payload.error || 'Login failed.');
      }
      setUser(payload.user);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const logout = async () => {
    if (desktop) {
      setUser(LOCAL_DESKTOP_USER);
      return;
    }
    if (typeof window !== 'undefined' && ['127.0.0.1', 'localhost'].includes(window.location.hostname)) {
      sessionStorage.setItem('docuverse_dev_logged_out', '1');
      setUser(null);
      return;
    }
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Checking session...
      </div>
    );
  }

  if (!user && publicPage && !showLogin) {
    return (
      <>
        {publicPage}
        <button
          type="button"
          onClick={() => setShowLogin(true)}
          className="fixed top-4 right-4 z-[70] rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          Sign in
        </button>
      </>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 p-6">
        <form
          onSubmit={login}
          className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4"
        >
          <div>
            <h1 className="text-lg font-bold text-slate-900">Sign in</h1>
            <p className="text-xs text-slate-500 mt-1">PyCentric internal workspace</p>
          </div>
          {error && (
            <p role="alert" className="text-xs rounded-lg bg-red-50 text-red-700 px-3 py-2">
              {error}
            </p>
          )}
          <label className="block text-xs font-medium text-slate-600">
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
          {publicPage && (
            <button
              type="button"
              onClick={() => setShowLogin(false)}
              className="w-full text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Back to public page
            </button>
          )}
        </form>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={user}>
      {children}
      <div className="fixed bottom-3 right-3 z-[60] flex items-center gap-2 rounded-full bg-slate-900/90 px-3 py-1.5 text-[11px] text-white shadow-lg">
        <span className="max-w-[180px] truncate">
          {user.tenantName} · {user.email}
        </span>
        <span className="rounded-full bg-white/15 px-1.5 py-0.5 uppercase">{user.role}</span>
        {desktop ? (
          <span className="rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-emerald-200">
            offline
          </span>
        ) : (
          <button type="button" onClick={() => void logout()} className="underline">
            Sign out
          </button>
        )}
      </div>
    </AuthContext.Provider>
  );
}