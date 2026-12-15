import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, ShieldCheck, Users } from 'lucide-react';
import { useAuth, type Role } from './AuthGate';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export function TenantAdmin() {
  const auth = useAuth();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!auth?.isPlatformAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/tenants');
      const ct = response.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        setTenants([]);
        return;
      }
      const payload = (await response.json()) as { tenants?: Tenant[]; error?: string };
      if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
      setTenants(Array.isArray(payload.tenants) ? payload.tenants : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tenants.');
    } finally {
      setLoading(false);
    }
  }, [auth?.isPlatformAdmin]);

  useEffect(() => {
    if (auth?.isPlatformAdmin) void load();
  }, [load, auth?.isPlatformAdmin]);

  const createTenant = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth?.isPlatformAdmin) return;
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      const response = await fetch('/api/admin/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, slug }),
      });
      const payload = (await response.json()) as { error?: string; ok?: boolean };
      if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
      setStatus(`Created tenant "${name}" (${slug}).`);
      setName('');
      setSlug('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create tenant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="tenant-admin-title">
      <header>
        <h1 id="tenant-admin-title" className="text-2xl font-bold tracking-tight">
          Tenant Administration
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Platform admin only. Current tenant: <strong>{auth?.tenantName}</strong> ({auth?.tenantSlug})
        </p>
      </header>

      {!auth?.isPlatformAdmin && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          You must be a platform admin to manage tenants.
        </div>
      )}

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

      {auth?.isPlatformAdmin && (
        <>
          <form onSubmit={createTenant} className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] p-5 grid gap-3 sm:grid-cols-4">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-1">
              Name
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-1">
              Slug
              <input
                type="text"
                required
                pattern="[a-z0-9-]+"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                placeholder="my-tenant"
              />
            </label>
            <span className="sm:col-span-1" />
            <button
              type="submit"
              disabled={loading}
              className="self-end inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Create tenant
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-2">
              <Users className="w-4 h-4" /> {tenants.length} tenants
            </div>
            <ul className="divide-y divide-slate-200 dark:divide-white/10">
              {tenants.map((tenant) => (
                <li key={tenant.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {tenant.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {tenant.slug} · {tenant.id}
                    </p>
                  </div>
                  {tenant.slug === 'default' && (
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      System tenant
                    </span>
                  )}
                </li>
              ))}
              {tenants.length === 0 && !loading && (
                <li className="px-4 py-8 text-center text-xs text-slate-500">No tenants found.</li>
              )}
            </ul>
          </div>

          <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5" /> Platform owners can create and manage tenants.
          </p>
        </>
      )}
    </section>
  );
}