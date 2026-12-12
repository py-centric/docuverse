import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  GitCompareArrows,
  PlusCircle,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { ApiEndpoint, ProjectRepo } from '../types/docs';
import {
  buildApiVersionSnapshots,
  computeApiVersionDiff,
  filterApiDiffEntries,
  formatApiDiffAsMarkdown,
  type ApiDiffCategory,
  type ApiDiffEntry,
} from '../utils/apiVersionDiff';

interface ApiVersionDiffViewerProps {
  endpoints: ApiEndpoint[];
  projects: ProjectRepo[];
  onInspectEndpoint?: (endpointId: string) => void;
}

const METHOD_COLORS: Record<ApiEndpoint['method'], string> = {
  GET: 'text-emerald-700 dark:text-emerald-400',
  POST: 'text-blue-700 dark:text-blue-400',
  PUT: 'text-amber-700 dark:text-amber-400',
  PATCH: 'text-amber-700 dark:text-amber-400',
  DELETE: 'text-red-700 dark:text-red-400',
};

const CATEGORY_META: Record<
  ApiDiffCategory,
  {
    label: string;
    accentBorder: string;
    textColor: string;
    dotColor: string;
  }
> = {
  breaking: {
    label: 'Breaking Change',
    accentBorder: 'border-l-red-500 dark:border-l-red-400',
    textColor: 'text-red-700 dark:text-red-400',
    dotColor: 'bg-red-500',
  },
  deprecated: {
    label: 'Deprecated',
    accentBorder: 'border-l-amber-500 dark:border-l-amber-400',
    textColor: 'text-amber-700 dark:text-amber-400',
    dotColor: 'bg-amber-500',
  },
  added: {
    label: 'Added Endpoint',
    accentBorder: 'border-l-emerald-500 dark:border-l-emerald-400',
    textColor: 'text-emerald-700 dark:text-emerald-400',
    dotColor: 'bg-emerald-500',
  },
  changed: {
    label: 'Schema Update',
    accentBorder: 'border-l-sky-500 dark:border-l-sky-400',
    textColor: 'text-sky-700 dark:text-sky-400',
    dotColor: 'bg-sky-500',
  },
};

export function ApiVersionDiffViewer({
  endpoints,
  projects,
  onInspectEndpoint,
}: ApiVersionDiffViewerProps) {
  const snapshots = useMemo(
    () => buildApiVersionSnapshots(endpoints, projects),
    [endpoints, projects]
  );

  const [fromVersion, setFromVersion] = useState<string>('v1.1.1');
  const [toVersion, setToVersion] = useState<string>('v1.2.0');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ApiDiffCategory>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedDiff, setCopiedDiff] = useState<boolean>(false);

  const report = useMemo(
    () => computeApiVersionDiff(fromVersion, toVersion, snapshots),
    [fromVersion, toVersion, snapshots]
  );

  const visibleChanges = useMemo(
    () =>
      filterApiDiffEntries(report.changes, {
        category: categoryFilter,
        projectId: projectFilter,
        query: searchQuery,
      }),
    [report.changes, categoryFilter, projectFilter, searchQuery]
  );

  const fromSnapshot = snapshots.find((s) => s.version === fromVersion);
  const toSnapshot = snapshots.find((s) => s.version === toVersion);
  const liveEndpointIds = useMemo(() => new Set(endpoints.map((e) => e.id)), [endpoints]);

  const handleSwapVersions = () => {
    setFromVersion(toVersion);
    setToVersion(fromVersion);
  };

  const handleCopyMarkdown = async () => {
    const md = formatApiDiffAsMarkdown(report);
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(md);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      try {
        const temp = document.createElement('textarea');
        temp.value = md;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        copied = document.execCommand('copy');
        document.body.removeChild(temp);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedDiff(true);
      window.setTimeout(() => setCopiedDiff(false), 1800);
    }
  };

  const renderDiffCard = (entry: ApiDiffEntry) => {
    const meta = CATEGORY_META[entry.category];
    const canInspect =
      Boolean(onInspectEndpoint) &&
      Boolean(entry.linkedEndpointId) &&
      liveEndpointIds.has(entry.linkedEndpointId!);

    return (
      <article
        key={entry.id}
        data-testid="api-diff-item"
        data-category={entry.category}
        className={`rounded-[24px] glass-surface border-l-[4px] ${meta.accentBorder} p-5 space-y-3.5`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className={`inline-flex items-center gap-1.5 font-bold ${meta.textColor}`}>
                <span className={`w-2 h-2 rounded-full ${meta.dotColor}`} aria-hidden="true" />
                {meta.label}
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className={`font-mono font-bold ${METHOD_COLORS[entry.method]}`}>
                {entry.method}
              </span>
              <code className="font-mono text-slate-900 dark:text-slate-100 font-semibold break-all">
                {entry.path}
              </code>
              {entry.fieldPath && (
                <>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <code className="font-mono text-[11px] text-[var(--accent)]">
                    {entry.fieldPath}
                  </code>
                </>
              )}
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {entry.title}
            </h3>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {entry.projectName}
            </span>
            {entry.sunsetDate && (
              <span className="font-mono text-[11px] tabular-nums text-amber-700 dark:text-amber-400">
                Sunset {entry.sunsetDate}
              </span>
            )}
            {canInspect && (
              <button
                type="button"
                data-testid="api-diff-inspect-endpoint"
                onClick={() => onInspectEndpoint?.(entry.linkedEndpointId!)}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                Inspect
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Before -> After Contract Comparison */}
        {(entry.beforeValue || entry.afterValue) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-red-50/75 dark:bg-red-950/25 border border-red-200/70 dark:border-red-900/40 space-y-1">
              <p className="text-[10px] font-mono font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                Before ({fromVersion})
              </p>
              <p className="font-mono text-slate-800 dark:text-slate-200 break-words">
                {entry.beforeValue ?? '--'}
              </p>
            </div>
            <div
              className={`p-3 rounded-2xl border space-y-1 ${
                entry.category === 'deprecated'
                  ? 'bg-amber-50/75 dark:bg-amber-950/25 border-amber-200/70 dark:border-amber-900/40'
                  : 'bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-200/70 dark:border-emerald-900/40'
              }`}
            >
              <p
                className={`text-[10px] font-mono font-semibold uppercase tracking-wider ${
                  entry.category === 'deprecated'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                After ({toVersion})
              </p>
              <p className="font-mono text-slate-800 dark:text-slate-200 break-words">
                {entry.afterValue ?? '--'}
              </p>
            </div>
          </div>
        )}

        {/* Migration Note */}
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <span className="font-semibold text-slate-800 dark:text-slate-100">Migration: </span>
          {entry.migrationHint}
        </p>
      </article>
    );
  };

  return (
    <div data-testid="api-version-diff-viewer" className="space-y-6">
      {/* Version Pair Comparison Control Panel */}
      <section
        aria-label="API version comparison controls"
        className="p-5 rounded-[28px] glass-surface space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="api-diff-from"
                className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
              >
                Base Version (From)
              </label>
              <select
                id="api-diff-from"
                data-testid="api-diff-from-select"
                value={fromVersion}
                onChange={(e) => setFromVersion(e.target.value)}
                className="px-3.5 py-2 text-xs font-mono font-semibold rounded-full glass-inset text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                {snapshots.map((s) => (
                  <option key={s.version} value={s.version}>
                    {s.version} ({s.status})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              data-testid="api-diff-swap"
              onClick={handleSwapVersions}
              aria-label="Swap base and target API versions"
              title="Swap versions"
              className="mt-5 p-2 rounded-full glass-inset text-slate-600 dark:text-slate-300 hover:text-[var(--accent)] hover:bg-white/80 dark:hover:bg-white/10 m3-interactive"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <label
                htmlFor="api-diff-to"
                className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
              >
                Target Version (To)
              </label>
              <select
                id="api-diff-to"
                data-testid="api-diff-to-select"
                value={toVersion}
                onChange={(e) => setToVersion(e.target.value)}
                className="px-3.5 py-2 text-xs font-mono font-semibold rounded-full glass-inset text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                {snapshots.map((s) => (
                  <option key={s.version} value={s.version}>
                    {s.version} ({s.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="api-diff-project-filter">
              Filter diff by repository
            </label>
            <select
              id="api-diff-project-filter"
              data-testid="api-diff-project-select"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-3.5 py-2 text-xs font-medium rounded-full glass-inset text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="all">All Services</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                data-testid="api-diff-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter path or field..."
                aria-label="Filter API version diff by endpoint path or field"
                className="pl-8 pr-3.5 py-2 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] w-48"
              />
            </div>

            <button
              type="button"
              data-testid="api-diff-copy-md"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
            >
              {copiedDiff ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedDiff ? 'Copied Diff' : 'Copy Diff (.md)'}
            </button>
          </div>
        </div>

        {/* Version Context Bar */}
        <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-2">
            <GitCompareArrows className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {fromVersion}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {toVersion}
            </span>
            {toSnapshot?.headline && (
              <>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span>{toSnapshot.headline}</span>
              </>
            )}
          </div>
          {fromSnapshot && toSnapshot && (
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {fromSnapshot.releasedAt} → {toSnapshot.releasedAt}
            </span>
          )}
        </div>
      </section>

      {/* Interactive Category Summary Strip */}
      <div
        role="tablist"
        aria-label="Filter API diff by change category"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={categoryFilter === 'all'}
          data-testid="api-diff-filter-all"
          onClick={() => setCategoryFilter('all')}
          className={`p-4 rounded-[22px] text-left transition-all m3-interactive ${
            categoryFilter === 'all'
              ? 'glass-surface ring-2 ring-[var(--accent)]'
              : 'glass-surface hover:bg-white/80 dark:hover:bg-white/[0.06]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold">Total Changes</span>
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <p
            data-testid="api-diff-count-total"
            className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100"
          >
            {report.summary.total}
          </p>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={categoryFilter === 'breaking'}
          data-testid="api-diff-filter-breaking"
          onClick={() => setCategoryFilter('breaking')}
          className={`p-4 rounded-[22px] text-left transition-all m3-interactive ${
            categoryFilter === 'breaking'
              ? 'glass-surface ring-2 ring-red-500'
              : 'glass-surface hover:bg-white/80 dark:hover:bg-white/[0.06]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-red-700 dark:text-red-400">
            <span className="font-semibold">Breaking Changes</span>
            <ShieldAlert className="w-4 h-4" />
          </div>
          <p
            data-testid="api-diff-count-breaking"
            className="mt-1.5 text-2xl font-extrabold tabular-nums text-red-700 dark:text-red-400"
          >
            {report.summary.breakingCount}
          </p>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={categoryFilter === 'deprecated'}
          data-testid="api-diff-filter-deprecated"
          onClick={() => setCategoryFilter('deprecated')}
          className={`p-4 rounded-[22px] text-left transition-all m3-interactive ${
            categoryFilter === 'deprecated'
              ? 'glass-surface ring-2 ring-amber-500'
              : 'glass-surface hover:bg-white/80 dark:hover:bg-white/[0.06]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-400">
            <span className="font-semibold">Deprecated Fields</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <p
            data-testid="api-diff-count-deprecated"
            className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-700 dark:text-amber-400"
          >
            {report.summary.deprecatedCount}
          </p>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={categoryFilter === 'added'}
          data-testid="api-diff-filter-added"
          onClick={() => setCategoryFilter('added')}
          className={`p-4 rounded-[22px] text-left transition-all m3-interactive ${
            categoryFilter === 'added'
              ? 'glass-surface ring-2 ring-emerald-500'
              : 'glass-surface hover:bg-white/80 dark:hover:bg-white/[0.06]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
            <span className="font-semibold">Added Endpoints</span>
            <PlusCircle className="w-4 h-4" />
          </div>
          <p
            data-testid="api-diff-count-added"
            className="mt-1.5 text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400"
          >
            {report.summary.addedEndpointsCount}
          </p>
        </button>
      </div>

      {/* Diff Results Feed */}
      {fromVersion === toVersion ? (
        <div className="p-10 rounded-[28px] glass-surface text-center space-y-1.5">
          <GitCompareArrows className="w-6 h-6 mx-auto text-slate-400" />
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Select two different API versions to compare
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Both selectors are currently set to {fromVersion}. Choose a different target version above.
          </p>
        </div>
      ) : visibleChanges.length === 0 ? (
        <div className="p-10 rounded-[28px] glass-surface text-center space-y-2">
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
            No matching diff entries
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try clearing the search query or switching back to All Changes.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setProjectFilter('all');
              setSearchQuery('');
            }}
            className="inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent-soft)] text-[var(--accent)]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">{visibleChanges.map(renderDiffCard)}</div>
      )}
    </div>
  );
}
