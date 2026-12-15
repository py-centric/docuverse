import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2, ShieldCheck, UserPlus, Users, XCircle } from 'lucide-react';
import { useAuth, type Role } from './AuthGate';

interface TeamUser {
  id: string;
  email: string;
  role: Role;
  disabled: boolean;
  created_at: string;
}

export function TeamAdmin() {
  const auth = useAuth();
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('viewer');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/users');
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setUsers([]);
        setStatus('Admin user management requires the Docuverse API server (unavailable in static preview).');
        return;
      }
      const payload = (await response.json()) as { users?: TeamUser[]; error?: string };
      if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
      setUsers(Array.isArray(payload.users) ? payload.users : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createUser = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
      setStatus(`Created ${email}.`);
      setEmail('');
      setPassword('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create the user.');
    } finally {
      setLoading(false);
    }
  };

  const disableUser = async (user: TeamUser) => {
    if (!window.confirm(`Disable ${user.email}?`)) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}/disable`, { method: 'POST' });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error || `HTTP ${response.status}`);
      }
      setStatus(`Disabled ${user.email}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disable the user.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="team-admin-title">
      <header>
        <h1 id="team-admin-title" className="text-2xl font-bold tracking-tight">
          Team and Roles
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Tenant: <strong>{auth?.tenantName}</strong> · signed in as {auth?.email} ({auth?.role})
        </p>
      </header>

      {status && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          {status}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs text-red-900">
          {error}
        </div>
      )}

      <form
        onSubmit={createUser}
        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] p-5 grid gap-3 sm:grid-cols-4"
      >
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-1">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-1">
          Temporary password
          <input
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-1">
          Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="mt-1 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="viewer">Viewer</option>
            <option value="editor">Editor</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <button
          type="submit"
          disabled={loading}
          className="self-end inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
          Add user
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-2">
          <Users className="w-4 h-4" /> {users.length} users
        </div>
        <ul className="divide-y divide-slate-200 dark:divide-white/10">
          {users.map((user) => (
            <li key={user.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.email}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {user.role} · {user.disabled ? 'disabled' : 'active'}
                </p>
              </div>
              {user.id !== auth?.userId && !user.disabled && (
                <button
                  type="button"
                  onClick={() => void disableUser(user)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-300"
                >
                  <XCircle className="w-3.5 h-3.5" /> Disable
                </button>
              )}
            </li>
          ))}
          {users.length === 0 && !loading && (
            <li className="px-4 py-8 text-center text-xs text-slate-500">No users found.</li>
          )}
        </ul>
      </div>

      <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
        <ShieldCheck className="w-3.5 h-3.5" /> Owner and admin roles can add or disable users.
      </p>
    </section>
  );
}