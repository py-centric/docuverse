import { useCallback, useEffect, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { useAuth } from './AuthGate';

interface Tenant {
  id: string;
  name: string;
  slug: string;
}

export function TenantSwitcher() {
  const auth = useAuth();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!auth) return;
    setLoading(true);
    try {
      const response = await fetch('/api/auth/tenants');
      if (!(response.headers.get('content-type') || '').includes('application/json')) return;
      const payload = (await response.json()) as { tenants?: Tenant[] };
      if (response.ok && payload.tenants) {
        setTenants(payload.tenants);
      }
    } catch {
      // Ignore errors
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    if (auth && tenants.length === 0) void load();
  }, [auth, tenants.length, load]);

  const switchTenant = async (tenantId: string) => {
    if (tenantId === auth?.tenantId) return;
    setLoading(true);
    try {
      const response = await fetch('/api/auth/switch-tenant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId }),
      });
      if (response.ok) {
        window.location.reload(); // Reload to refresh auth context
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
      setOpen(false);
    }
  };

  if (tenants.length <= 1 && !auth?.isPlatformAdmin) {
    return null; // No need to show switcher for single tenant non-platform users
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
        aria-label="Switch tenant"
        aria-expanded={open}
      >
        <Building2 className="w-3.5 h-3.5" />
        <span className="hidden sm:inline truncate max-w-[120px]">{auth?.tenantName}</span>
        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">({auth?.tenantSlug})</span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed right-4 top-14 z-50 w-64 origin-top-right rounded-[16px] glass-modal shadow-lg border border-slate-200/60 dark:border-white/10 animate-in fade-in-20 zoom-in-95">
            <div className="p-2">
              {loading ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
                </div>
              ) : (
                <ul className="space-y-1" role="menu">
                  {tenants.map((tenant) => (
                    <li key={tenant.id}>
                      <button
                        type="button"
                        onClick={() => void switchTenant(tenant.id)}
                        disabled={tenant.id === auth?.tenantId || loading}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium m3-interactive ${
                          tenant.id === auth?.tenantId
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] cursor-default'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/6'
                        }`}
                        role="menuitem"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{tenant.name}</span>
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                            {tenant.slug}
                          </span>
                        </div>
                        {tenant.id === auth?.tenantId && (
                          <span className="text-[10px] text-[var(--accent)]">Current</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}