import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Calendar,
  CornerDownLeft,
  FileText,
  FolderGit2,
  History,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DocEngine,
  ProjectRepo,
  SearchDateRange,
  SearchDocType,
  SearchResult,
} from '../types/docs';
import {
  computeSearchFacetCounts,
  DEFAULT_SEARCH_HISTORY,
  MAX_SEARCH_HISTORY,
  querySearchIndex,
  recordSearchQuery,
  removeSearchQuery,
  type InvertedIndex,
  type SearchSortOrder,
} from '../utils/searchIndex';

const SEARCH_HISTORY_STORAGE_KEY = 'docatlas.searchHistory.v1';
const SEARCH_HISTORY_SYNC_EVENT = 'docatlas-search-history-sync';

function loadStoredSearchHistory(): string[] {
  if (typeof window === 'undefined') return DEFAULT_SEARCH_HISTORY;
  try {
    const raw = window.localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY);
    if (!raw) return DEFAULT_SEARCH_HISTORY;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .slice(0, MAX_SEARCH_HISTORY);
    }
  } catch {
    // Fallback to default history
  }
  return DEFAULT_SEARCH_HISTORY;
}

function saveStoredSearchHistory(history: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SEARCH_HISTORY_STORAGE_KEY,
      JSON.stringify(history.slice(0, MAX_SEARCH_HISTORY))
    );
    window.dispatchEvent(new CustomEvent(SEARCH_HISTORY_SYNC_EVENT));
  } catch {
    // Ignore storage write errors
  }
}

interface SearchPanelProps {
  index: InvertedIndex;
  projects: ProjectRepo[];
  onNavigateResult: (result: SearchResult) => void;
  onRebuildIndex: () => void;
  isModal?: boolean;
  onClose?: () => void;
}

const DOC_TYPE_LABELS: Record<SearchDocType, string> = {
  guide: 'Guide',
  api: 'API Endpoint',
  reference: 'SDK / Crate Ref',
  diagram: 'Diagram',
  changelog: 'Changelog',
};

const DATE_RANGE_LABELS: Record<SearchDateRange, string> = {
  all: 'Any Modified Date',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  older: 'Older than 90 days',
};

export function SearchWorkspace({
  index,
  projects,
  onNavigateResult,
  onRebuildIndex,
  isModal = false,
  onClose,
}: SearchPanelProps) {
  const [query, setQuery] = useState('');
  const [searchHistory, setSearchHistory] = useState<string[]>(() => loadStoredSearchHistory());
  const [projectFilter, setProjectFilter] = useState('all');
  const [docTypeFilter, setDocTypeFilter] = useState<SearchDocType | 'all'>('all');
  const [dateRangeFilter, setDateRangeFilter] = useState<SearchDateRange>('all');
  const [updatedAfterFilter, setUpdatedAfterFilter] = useState('');
  const [engineFilter, setEngineFilter] = useState<DocEngine | 'all'>('all');
  const [versionFilter, setVersionFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SearchSortOrder>('relevance');
  const [rebuiltNotice, setRebuiltNotice] = useState(false);
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleSync = () => {
      setSearchHistory(loadStoredSearchHistory());
    };
    window.addEventListener(SEARCH_HISTORY_SYNC_EVENT, handleSync);
    return () => {
      window.removeEventListener(SEARCH_HISTORY_SYNC_EVENT, handleSync);
    };
  }, []);

  const commitSearchQuery = (rawQuery: string) => {
    if (debounceTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const trimmed = rawQuery.trim();
    if (!trimmed) return;
    setSearchHistory((prev) => {
      const next = recordSearchQuery(prev, trimmed, MAX_SEARCH_HISTORY);
      saveStoredSearchHistory(next);
      return next;
    });
  };

  const handleRemoveHistoryItem = (itemToRemove: string) => {
    setSearchHistory((prev) => {
      const next = removeSearchQuery(prev, itemToRemove);
      saveStoredSearchHistory(next);
      return next;
    });
  };

  const handleClearSearchHistory = () => {
    setSearchHistory([]);
    saveStoredSearchHistory([]);
  };

  const handleRerunHistoryQuery = (historyQuery: string) => {
    setQuery(historyQuery);
    commitSearchQuery(historyQuery);
  };

  // Automatically record non-empty queries after the user pauses typing for 750ms
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    debounceTimerRef.current = window.setTimeout(() => {
      setSearchHistory((prev) => {
        const next = recordSearchQuery(prev, trimmed, MAX_SEARCH_HISTORY);
        saveStoredSearchHistory(next);
        return next;
      });
    }, 750);
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [query]);

  const availableVersions = useMemo(
    () =>
      Array.from(
        new Set(projects.flatMap((p) => p.versions.map((v) => v.version)))
      ),
    [projects]
  );

  const facetCounts = useMemo(
    () =>
      computeSearchFacetCounts(index, query, {
        projectId: projectFilter,
        docType: docTypeFilter,
        dateRange: dateRangeFilter,
        updatedAfter: updatedAfterFilter || undefined,
        engine: engineFilter,
        version: versionFilter,
      }),
    [
      index,
      query,
      projectFilter,
      docTypeFilter,
      dateRangeFilter,
      updatedAfterFilter,
      engineFilter,
      versionFilter,
    ]
  );

  const results = useMemo(
    () =>
      querySearchIndex(index, query, {
        projectId: projectFilter,
        docType: docTypeFilter,
        dateRange: dateRangeFilter,
        updatedAfter: updatedAfterFilter || undefined,
        engine: engineFilter,
        version: versionFilter,
        sortBy,
        limit: isModal ? 15 : 35,
      }),
    [
      index,
      query,
      projectFilter,
      docTypeFilter,
      dateRangeFilter,
      updatedAfterFilter,
      engineFilter,
      versionFilter,
      sortBy,
      isModal,
    ]
  );

  const hasActiveFilters =
    projectFilter !== 'all' ||
    docTypeFilter !== 'all' ||
    dateRangeFilter !== 'all' ||
    updatedAfterFilter.trim() !== '' ||
    engineFilter !== 'all' ||
    versionFilter !== 'all';

  const handleResetFilters = () => {
    setProjectFilter('all');
    setDocTypeFilter('all');
    setDateRangeFilter('all');
    setUpdatedAfterFilter('');
    setEngineFilter('all');
    setVersionFilter('all');
  };

  const handleRebuild = () => {
    onRebuildIndex();
    setRebuiltNotice(true);
    setTimeout(() => setRebuiltNotice(false), 2200);
  };

  const prefix = isModal ? 'm' : 'p';
  const activeProjectName =
    projectFilter !== 'all'
      ? projects.find((p) => p.id === projectFilter)?.name ?? projectFilter
      : null;

  return (
    <div className="space-y-3.5">
      {!isModal && (
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Full-Text Search & Index Inspector
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Inverted TF-IDF index spanning Zensical guides, Sphinx autodoc symbols, Cargo crates, OpenAPI specs, diagrams, and changelogs.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRebuild}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full glass-inset text-slate-800 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {rebuiltNotice ? 'Index Rebuilt' : 'Rebuild Search Index'}
          </button>
        </div>
      )}

      {/* Index Stats Summary (Full Page Mode) */}
      {!isModal && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-[22px] glass-surface">
            <p className="text-xs text-slate-500 dark:text-slate-400">Indexed Documents</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {index.stats.totalDocuments}
            </p>
          </div>
          <div className="p-4 rounded-[22px] glass-surface">
            <p className="text-xs text-slate-500 dark:text-slate-400">Unique Inverted Tokens</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {index.stats.uniqueTokens.toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-[22px] glass-surface">
            <p className="text-xs text-slate-500 dark:text-slate-400">Engines Indexed</p>
            <p className="mt-1 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-200">
              Zensical {index.stats.byEngine.zensical} · Cargo {index.stats.byEngine.cargo} · Sphinx{' '}
              {index.stats.byEngine.sphinx} · OpenAPI {index.stats.byEngine.openapi}
            </p>
          </div>
          <div className="p-4 rounded-[22px] glass-surface">
            <p className="text-xs text-slate-500 dark:text-slate-400">Last Build Latency</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {index.stats.buildDurationMs} ms
            </p>
          </div>
        </div>
      )}

      {/* Search Input & Multi-Dimensional Facet Filters */}
      <div className="space-y-2.5">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
          <label htmlFor={isModal ? 'modal-search-input' : 'page-search-input'} className="sr-only">
            Search across all repositories
          </label>
          <input
            id={isModal ? 'modal-search-input' : 'page-search-input'}
            data-testid={`${prefix}-search-input`}
            autoFocus={isModal}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter' && query.trim()) {
                e.preventDefault();
                commitSearchQuery(query);
              }
            }}
            placeholder="Search symbols, APIs, guides, Sphinx classes, Cargo structs, or diagrams..."
            className="w-full pl-11 pr-24 py-2.5 text-sm rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <div className="absolute right-2.5 flex items-center gap-1">
            {query.trim().length > 0 && (
              <button
                type="button"
                data-testid={`${prefix}-save-query-button`}
                onClick={() => commitSearchQuery(query)}
                title="Save query to Search History (Enter)"
                aria-label="Save query to Search History"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90 m3-interactive"
              >
                <CornerDownLeft className="w-3 h-3" />
                Save
              </button>
            )}
            {isModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search modal"
                className="p-1.5 rounded-full text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Search History Bar (Last 5 Search Queries) */}
        <div
          data-testid={`${prefix}-search-history`}
          aria-label="Search History"
          className="px-3.5 py-2 rounded-[18px] glass-inset flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 mr-1 whitespace-nowrap">
              <History className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Search History</span>
              <span
                data-testid={`${prefix}-search-history-count`}
                className="font-mono tabular-nums text-slate-400 dark:text-slate-500"
              >
                ({searchHistory.length}/{MAX_SEARCH_HISTORY})
              </span>
            </span>

            {searchHistory.length === 0 ? (
              <span
                data-testid={`${prefix}-search-history-empty`}
                className="text-xs text-slate-500 dark:text-slate-400"
              >
                No recent searches saved yet -- type a query and press Enter to save up to 5 searches.
              </span>
            ) : (
              searchHistory.map((histQuery, idx) => {
                const isCurrent = query.trim().toLowerCase() === histQuery.toLowerCase();
                return (
                  <div
                    key={histQuery}
                    className={`inline-flex items-center rounded-full text-xs transition-colors ${
                      isCurrent
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] font-semibold'
                        : 'bg-white/65 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`${prefix}-history-query-${idx}`}
                      onClick={() => handleRerunHistoryQuery(histQuery)}
                      title={`Re-run search for "${histQuery}"`}
                      className="pl-2.5 pr-1.5 py-1 inline-flex items-center gap-1.5 rounded-l-full focus:outline-none"
                    >
                      <span className="truncate max-w-[160px]">{histQuery}</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`${prefix}-history-remove-${idx}`}
                      onClick={() => handleRemoveHistoryItem(histQuery)}
                      aria-label={`Remove ${histQuery} from search history`}
                      title="Remove from history"
                      className="pr-2 pl-1 py-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-r-full focus:outline-none"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {searchHistory.length > 0 && (
            <button
              type="button"
              data-testid={`${prefix}-clear-history`}
              onClick={handleClearSearchHistory}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3 h-3" />
              Clear history
            </button>
          )}
        </div>

        {/* Document Type Quick-Filter Segmented Strip with Live Facet Counts */}
        <div
          role="group"
          aria-label="Quick filter by document type"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              { id: 'all', label: 'All Types' },
              { id: 'guide', label: 'Guides' },
              { id: 'api', label: 'API Endpoints' },
              { id: 'reference', label: 'SDK & Crate Reference' },
              { id: 'diagram', label: 'Diagrams' },
              { id: 'changelog', label: 'Changelogs' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`${prefix}-doctype-pill-${item.id}`}
              aria-pressed={docTypeFilter === item.id}
              onClick={() => setDocTypeFilter(item.id)}
              className={`px-3 py-1 text-xs font-medium rounded-full m3-interactive whitespace-nowrap inline-flex items-center gap-1.5 ${
                docTypeFilter === item.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] font-semibold'
                  : 'glass-inset text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono text-[10px] tabular-nums opacity-75">
                {facetCounts.byDocType[item.id] ?? 0}
              </span>
            </button>
          ))}
        </div>

        {/* Structured Facet Dropdowns: Repository, Document Type, Last-Modified Date Preset, Modified Since Date, Engine, Version, Sort */}
        <div className="flex flex-wrap items-center gap-2">
          {/* 1. Repository Filter */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-inset">
            <FolderGit2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <label htmlFor={`${prefix}-repo`} className="sr-only">
              Filter by repository
            </label>
            <select
              id={`${prefix}-repo`}
              data-testid={`${prefix}-filter-repo`}
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="text-xs bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="all">
                All Repositories ({facetCounts.byProject.all ?? 0})
              </option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({facetCounts.byProject[p.id] ?? 0})
                </option>
              ))}
            </select>
          </div>

          {/* 2. Document Type Filter (API vs Guide vs Reference vs Diagram vs Changelog) */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-inset">
            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <label htmlFor={`${prefix}-doctype`} className="sr-only">
              Filter by document type
            </label>
            <select
              id={`${prefix}-doctype`}
              data-testid={`${prefix}-filter-doctype`}
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value as SearchDocType | 'all')}
              className="text-xs bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="all">
                All Document Types ({facetCounts.byDocType.all ?? 0})
              </option>
              <option value="guide">
                Guides & Architecture ({facetCounts.byDocType.guide ?? 0})
              </option>
              <option value="api">
                API Endpoints ({facetCounts.byDocType.api ?? 0})
              </option>
              <option value="reference">
                SDK & Crate Reference ({facetCounts.byDocType.reference ?? 0})
              </option>
              <option value="diagram">
                Interactive Diagrams ({facetCounts.byDocType.diagram ?? 0})
              </option>
              <option value="changelog">
                Changelogs & Release Notes ({facetCounts.byDocType.changelog ?? 0})
              </option>
            </select>
          </div>

          {/* 3. Last-Modified Date Preset Filter */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-inset">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <label htmlFor={`${prefix}-date`} className="sr-only">
              Filter by last-modified date range
            </label>
            <select
              id={`${prefix}-date`}
              data-testid={`${prefix}-filter-date`}
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value as SearchDateRange)}
              className="text-xs bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="all">
                Any Modified Date ({facetCounts.byDateRange.all ?? 0})
              </option>
              <option value="7d">
                Modified in last 7 days ({facetCounts.byDateRange['7d'] ?? 0})
              </option>
              <option value="30d">
                Modified in last 30 days ({facetCounts.byDateRange['30d'] ?? 0})
              </option>
              <option value="90d">
                Modified in last 90 days ({facetCounts.byDateRange['90d'] ?? 0})
              </option>
              <option value="older">
                Older than 90 days ({facetCounts.byDateRange.older ?? 0})
              </option>
            </select>
          </div>

          {/* 4. Exact "Modified Since" Date Cutoff Input */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-inset">
            <label
              htmlFor={`${prefix}-updated-after`}
              className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              Since
            </label>
            <input
              id={`${prefix}-updated-after`}
              data-testid={`${prefix}-filter-updated-after`}
              type="date"
              value={updatedAfterFilter}
              onChange={(e) => setUpdatedAfterFilter(e.target.value)}
              className="text-xs font-mono bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
            />
          </div>

          {/* 5. Engine Filter */}
          <label htmlFor={`${prefix}-engine`} className="sr-only">
            Filter by documentation engine
          </label>
          <select
            id={`${prefix}-engine`}
            data-testid={`${prefix}-filter-engine`}
            value={engineFilter}
            onChange={(e) => setEngineFilter(e.target.value as DocEngine | 'all')}
            className="px-3 py-1.5 text-xs rounded-full glass-inset text-slate-800 dark:text-slate-100 focus:outline-none"
          >
            <option value="all">All Engines</option>
            <option value="zensical">Zensical</option>
            <option value="cargo">Cargo Docs</option>
            <option value="sphinx">Sphinx</option>
            <option value="openapi">OpenAPI</option>
          </select>

          {/* 6. Version Filter */}
          <label htmlFor={`${prefix}-ver`} className="sr-only">
            Filter by version
          </label>
          <select
            id={`${prefix}-ver`}
            data-testid={`${prefix}-filter-version`}
            value={versionFilter}
            onChange={(e) => setVersionFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono rounded-full glass-inset text-slate-800 dark:text-slate-100 focus:outline-none"
          >
            <option value="all">All Versions</option>
            {availableVersions.map((ver) => (
              <option key={ver} value={ver}>
                {ver}
              </option>
            ))}
          </select>

          {/* 7. Sort Order (Relevance vs Last Modified Date) */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-inset">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <label htmlFor={`${prefix}-sort`} className="sr-only">
              Sort search results
            </label>
            <select
              id={`${prefix}-sort`}
              data-testid={`${prefix}-sort-by`}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SearchSortOrder)}
              className="text-xs bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="newest">Sort: Modified (Newest)</option>
              <option value="oldest">Sort: Modified (Oldest)</option>
            </select>
          </div>

          <span
            data-testid={`${prefix}-result-count`}
            className="ml-auto text-xs tabular-nums text-slate-500 dark:text-slate-400"
          >
            {results.length} result{results.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Active Filter Summary Chips */}
        {hasActiveFilters && (
          <div
            data-testid={`${prefix}-active-filters`}
            className="flex flex-wrap items-center gap-1.5 pt-0.5"
          >
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
              Active filters:
            </span>
            {activeProjectName && (
              <button
                type="button"
                onClick={() => setProjectFilter('all')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85"
              >
                <span>Repo: {activeProjectName}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {docTypeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setDocTypeFilter('all')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85"
              >
                <span>Type: {DOC_TYPE_LABELS[docTypeFilter]}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {dateRangeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setDateRangeFilter('all')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85"
              >
                <span>Modified: {DATE_RANGE_LABELS[dateRangeFilter]}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {updatedAfterFilter.trim() !== '' && (
              <button
                type="button"
                onClick={() => setUpdatedAfterFilter('')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85"
              >
                <span>Since: {updatedAfterFilter}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {engineFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setEngineFilter('all')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85"
              >
                <span>Engine: {engineFilter}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {versionFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setVersionFilter('all')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85"
              >
                <span>Version: {versionFilter}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              data-testid={`${prefix}-reset-filters`}
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Results List */}
      <div
        data-testid={`${prefix}-results-list`}
        className={`rounded-[24px] glass-surface divide-y divide-slate-200/60 dark:divide-white/10 overflow-hidden ${
          isModal ? 'max-h-[370px] overflow-y-auto' : ''
        }`}
      >
        {results.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No matching documentation found
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Try broadening your repository, document type, or last-modified date filters.
            </p>
          </div>
        ) : (
          results.map((res) => (
            <button
              key={res.doc.id}
              type="button"
              onClick={() => {
                if (query.trim()) {
                  commitSearchQuery(query);
                }
                onNavigateResult(res);
                onClose?.();
              }}
              className="w-full text-left px-4 py-3.5 hover:bg-white/60 dark:hover:bg-white/[0.04] transition-colors flex items-start justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {res.doc.projectName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{res.doc.version}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--accent)]">
                    {DOC_TYPE_LABELS[res.doc.docType]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{res.doc.engine}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Updated {res.doc.updatedAt}</span>
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {res.doc.title}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {res.snippet}
                </p>
              </div>
              <div className="shrink-0 flex flex-col items-end gap-1.5">
                {query.trim() && (
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    score {res.score.toFixed(1)}
                  </span>
                )}
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export function SearchModal(props: Omit<SearchPanelProps, 'isModal'> & { open: boolean }) {
  if (!props.open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global repository search"
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 px-4 bg-slate-950/45 backdrop-blur-sm"
      onClick={props.onClose}
    >
      <div
        className="w-full max-w-3xl rounded-[28px] glass-modal p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <SearchWorkspace {...props} isModal />
      </div>
    </div>
  );
}
