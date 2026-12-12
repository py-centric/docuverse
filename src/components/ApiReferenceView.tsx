import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Braces,
  Check,
  Code2,
  Copy,
  FileCode2,
  Gauge,
  GitCompareArrows,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Terminal,
  Trash2,
  Webhook,
} from 'lucide-react';
import { SAMPLE_AUTOGEN_SPECS } from '../data/portalData';
import type { ApiEndpoint, ProjectRepo } from '../types/docs';
import { autoGenerateApiEndpoints } from '../utils/docUtils';
import {
  SNIPPET_LANGUAGES,
  generateApiSnippet,
  resolveEndpointRequest,
  type SnippetLanguage,
} from '../utils/apiSnippetGenerator';
import {
  buildMockResponseForStatus,
  executeConsoleRequest,
  type ConsoleExecutionResult,
  type ConsoleHeaderEntry,
  type MockStatusCode,
} from '../utils/apiResponseSchemas';
import { JsonSchemaTree } from './JsonSchemaTree';
import { OpenApiSpecViewer } from './OpenApiSpecViewer';
import { GraphApiViewer } from './GraphApiViewer';
import { ApiVersionDiffViewer } from './ApiVersionDiffViewer';
import { ApiRateLimitsSection } from './ApiRateLimitsSection';
import {
  BookmarkCollectionPicker,
  type BookmarkControllerProps,
} from './BookmarkControls';

interface ApiReferenceViewProps {
  projects: ProjectRepo[];
  endpoints: ApiEndpoint[];
  selectedEndpointId: string;
  bookmarkController: BookmarkControllerProps;
  onSelectEndpoint: (id: string) => void;
  onAddGeneratedEndpoints: (newEndpoints: ApiEndpoint[]) => void;
  onNavigateDoc: (docId: string, projectId: string) => void;
}

type ApiWorkspaceMode = 'rest' | 'openapi' | 'graphapi' | 'diff' | 'ratelimits';

const METHOD_COLORS: Record<ApiEndpoint['method'], string> = {
  GET: 'text-emerald-700 dark:text-emerald-400',
  POST: 'text-blue-700 dark:text-blue-400',
  PUT: 'text-amber-700 dark:text-amber-400',
  PATCH: 'text-amber-700 dark:text-amber-400',
  DELETE: 'text-red-700 dark:text-red-400',
};

const STATUS_BADGE_COLORS: Record<MockStatusCode, string> = {
  '200': 'text-emerald-700 dark:text-emerald-400',
  '400': 'text-amber-700 dark:text-amber-400',
  '500': 'text-red-700 dark:text-red-400',
};

function getStatusColorClass(status: number): string {
  if (status >= 200 && status < 300) return 'text-emerald-700 dark:text-emerald-400';
  if (status >= 400 && status < 500) return 'text-amber-700 dark:text-amber-400';
  return 'text-red-700 dark:text-red-400';
}

export function ApiReferenceView({
  projects,
  endpoints,
  selectedEndpointId,
  bookmarkController,
  onSelectEndpoint,
  onAddGeneratedEndpoints,
  onNavigateDoc,
}: ApiReferenceViewProps) {
  const [workspaceMode, setWorkspaceMode] = useState<ApiWorkspaceMode>('rest');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [versionFilter, setVersionFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [snippetLang, setSnippetLang] = useState<SnippetLanguage>('curl');
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Interactive JSON Response Schema & Mock Status Tabs (200, 400, 500)
  const [mockStatusTab, setMockStatusTab] = useState<MockStatusCode>('200');
  const [schemaDisplayMode, setSchemaDisplayMode] = useState<'tree' | 'raw'>('tree');

  // Interactive Live Testing Console state
  const [consoleAuthToken, setConsoleAuthToken] = useState<string>('da_live_ed25519_demo_94f1');
  const [consoleCustomHeaders, setConsoleCustomHeaders] = useState<ConsoleHeaderEntry[]>([
    { key: 'X-Client-Env', value: 'portal-sandbox' },
  ]);
  const [consoleBodyByEndpoint, setConsoleBodyByEndpoint] = useState<Record<string, string>>({});
  const [consoleSimulateStatus, setConsoleSimulateStatus] = useState<'auto' | MockStatusCode>('auto');
  const [consoleOutputTab, setConsoleOutputTab] = useState<'tree' | 'raw' | 'headers'>('tree');
  const [lastExecution, setLastExecution] = useState<ConsoleExecutionResult | null>(null);
  const [executionHistory, setExecutionHistory] = useState<ConsoleExecutionResult[]>([]);

  // Auto-generator workbench state
  const [showGenerator, setShowGenerator] = useState(false);
  const [genFormat, setGenFormat] = useState<'openapi-json' | 'sphinx-http' | 'rustdoc-routes'>(
    'openapi-json'
  );
  const [genProjectId, setGenProjectId] = useState(projects[0]?.id ?? 'nexus-gateway');
  const [genSpecText, setGenSpecText] = useState(SAMPLE_AUTOGEN_SPECS['openapi-json']);
  const [genFeedback, setGenFeedback] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const allVersions = Array.from(new Set(endpoints.map((e) => e.version)));

  const filtered = endpoints.filter((ep) => {
    if (projectFilter !== 'all' && ep.projectId !== projectFilter) return false;
    if (versionFilter !== 'all' && ep.version !== versionFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeEndpoint =
    filtered.find((e) => e.id === selectedEndpointId) ?? filtered[0] ?? endpoints[0];

  const activeBodyText = activeEndpoint
    ? consoleBodyByEndpoint[activeEndpoint.id] ?? activeEndpoint.requestExample ?? ''
    : '';

  useEffect(() => {
    setLastExecution(null);
  }, [activeEndpoint?.id]);

  const endpointForSnippet = useMemo(
    () =>
      activeEndpoint
        ? {
            ...activeEndpoint,
            requestExample: activeBodyText || activeEndpoint.requestExample,
          }
        : null,
    [activeEndpoint, activeBodyText]
  );

  const resolvedRequest = useMemo(
    () => (endpointForSnippet ? resolveEndpointRequest(endpointForSnippet, paramValues) : null),
    [endpointForSnippet, paramValues]
  );

  const activeSnippet = useMemo(
    () =>
      endpointForSnippet
        ? generateApiSnippet(endpointForSnippet, snippetLang, paramValues)
        : '',
    [endpointForSnippet, snippetLang, paramValues]
  );

  const activeMockResponse = useMemo(
    () =>
      activeEndpoint ? buildMockResponseForStatus(activeEndpoint, mockStatusTab) : null,
    [activeEndpoint, mockStatusTab]
  );

  const handleCopySnippet = async () => {
    if (!activeSnippet) return;
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(activeSnippet);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      try {
        const temp = document.createElement('textarea');
        temp.value = activeSnippet;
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
      setCopiedSnippet(true);
      window.setTimeout(() => setCopiedSnippet(false), 1800);
    }
  };

  const handleExecuteConsole = () => {
    if (!activeEndpoint) return;
    const result = executeConsoleRequest({
      endpoint: activeEndpoint,
      paramValues,
      customHeaders: consoleCustomHeaders,
      bodyText: activeBodyText,
      authToken: consoleAuthToken,
      simulateStatus: consoleSimulateStatus,
    });
    setLastExecution(result);
    if (result.ok) {
      setExecutionHistory((prev) => [result, ...prev].slice(0, 5));
    }
  };

  const handleAddCustomHeader = () => {
    setConsoleCustomHeaders((prev) => [...prev, { key: '', value: '' }]);
  };

  const handleUpdateCustomHeader = (index: number, field: 'key' | 'value', val: string) => {
    setConsoleCustomHeaders((prev) =>
      prev.map((h, i) => (i === index ? { ...h, [field]: val } : h))
    );
  };

  const handleRemoveCustomHeader = (index: number) => {
    setConsoleCustomHeaders((prev) => prev.filter((_, i) => i !== index));
  };

  const handleTryFromOpenApi = (endpointId: string) => {
    onSelectEndpoint(endpointId);
    setProjectFilter('all');
    setVersionFilter('all');
    setSearchTerm('');
    setWorkspaceMode('rest');
  };

  const handleFormatChange = (nextFormat: 'openapi-json' | 'sphinx-http' | 'rustdoc-routes') => {
    setGenFormat(nextFormat);
    setGenSpecText(SAMPLE_AUTOGEN_SPECS[nextFormat]);
    setGenFeedback(null);
  };

  const handleGenerate = () => {
    const targetProject = projectMap.get(genProjectId);
    const ver = targetProject?.latestVersion ?? 'v1.2.0';
    const result = autoGenerateApiEndpoints(genSpecText, genFormat, genProjectId, ver);
    if (result.warnings.length > 0 && result.endpoints.length === 0) {
      setGenFeedback({ kind: 'warn', text: result.warnings[0] });
      return;
    }
    onAddGeneratedEndpoints(result.endpoints);
    onSelectEndpoint(result.endpoints[0].id);
    setGenFeedback({
      kind: 'ok',
      text: `Generated ${result.endpoints.length} endpoint${result.endpoints.length > 1 ? 's' : ''} and re-indexed full-text search.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Row with Mode Switcher (REST Explorer | OpenAPI 3.1 | Graph API) */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-extrabold tracking-[-0.025em] text-slate-900 dark:text-slate-50">
            API Reference, Live Console & Spec Viewers
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Inspect collapsible JSON response schemas, execute live requests, or browse unified OpenAPI 3.1 and Graph API specifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="API workspace viewer mode"
            className="flex flex-wrap items-center gap-0.5 p-1 rounded-2xl sm:rounded-full glass-inset max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'rest'}
              data-testid="api-mode-rest"
              onClick={() => setWorkspaceMode('rest')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                workspaceMode === 'rest'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Webhook className="w-3.5 h-3.5" />
              REST Explorer
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'openapi'}
              data-testid="api-mode-openapi"
              onClick={() => setWorkspaceMode('openapi')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                workspaceMode === 'openapi'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              OpenAPI 3.1
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'graphapi'}
              data-testid="api-mode-graphapi"
              onClick={() => setWorkspaceMode('graphapi')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                workspaceMode === 'graphapi'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              Graph API
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'diff'}
              data-testid="api-mode-diff"
              onClick={() => setWorkspaceMode('diff')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                workspaceMode === 'diff'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              Version Diff
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'ratelimits'}
              data-testid="api-mode-ratelimits"
              onClick={() => setWorkspaceMode('ratelimits')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                workspaceMode === 'ratelimits'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              Rate Limits
            </button>
          </div>

          {workspaceMode === 'rest' && (
            <button
              type="button"
              onClick={() => setShowGenerator((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {showGenerator ? 'Close Auto-Generator' : 'Auto-Generate Reference'}
            </button>
          )}
        </div>
      </div>

      {/* Mode: OpenAPI 3.1 Viewer */}
      {workspaceMode === 'openapi' ? (
        <OpenApiSpecViewer
          endpoints={endpoints}
          projects={projects}
          onTryInConsole={handleTryFromOpenApi}
        />
      ) : workspaceMode === 'graphapi' ? (
        /* Mode: Graph API / GraphQL Viewer */
        <GraphApiViewer />
      ) : workspaceMode === 'diff' ? (
        /* Mode: API Version Diff Viewer */
        <ApiVersionDiffViewer
          endpoints={endpoints}
          projects={projects}
          onInspectEndpoint={handleTryFromOpenApi}
        />
      ) : workspaceMode === 'ratelimits' ? (
        /* Mode: API Rate Limiter Documentation Section */
        <ApiRateLimitsSection
          onOpenRateLimitDoc={() => onNavigateDoc('nexus-rate-limiter', 'nexus-gateway')}
        />
      ) : (
        /* Mode: REST Explorer, Collapsible Schema Tree & Live Testing Console */
        <>
          {/* Auto-Generation Workbench */}
          {showGenerator && (
            <section
              aria-label="API reference auto-generator"
              className="p-5 rounded-[24px] glass-surface space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Source-to-Reference Auto-Generator
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Parse OpenAPI 3.1 JSON, Sphinx httpdomain directives, or Rustdoc route attributes into live portal endpoints.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="autogen-format">
                    Specification format
                  </label>
                  <select
                    id="autogen-format"
                    value={genFormat}
                    onChange={(e) =>
                      handleFormatChange(
                        e.target.value as 'openapi-json' | 'sphinx-http' | 'rustdoc-routes'
                      )
                    }
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                  >
                    <option value="openapi-json">OpenAPI 3.1 JSON</option>
                    <option value="sphinx-http">Sphinx httpdomain (.rst)</option>
                    <option value="rustdoc-routes">Cargo Rustdoc (#[route])</option>
                  </select>

                  <label className="sr-only" htmlFor="autogen-project">
                    Target repository
                  </label>
                  <select
                    id="autogen-project"
                    value={genProjectId}
                    onChange={(e) => setGenProjectId(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.latestVersion})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="autogen-source-input" className="sr-only">
                  API source definition
                </label>
                <textarea
                  id="autogen-source-input"
                  rows={7}
                  value={genSpecText}
                  onChange={(e) => setGenSpecText(e.target.value)}
                  className="w-full p-3.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  {genFeedback && (
                    <p
                      role="status"
                      className={`text-xs font-medium ${
                        genFeedback.kind === 'ok'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {genFeedback.text}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Parse & Add Endpoints
                </button>
              </div>
            </section>
          )}

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px]">
              <label htmlFor="api-filter-search" className="sr-only">
                Filter endpoints
              </label>
              <input
                id="api-filter-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by path, method, or summary..."
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
            <label htmlFor="api-filter-project" className="sr-only">
              Filter by repository
            </label>
            <select
              id="api-filter-project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Repositories</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <label htmlFor="api-filter-version" className="sr-only">
              Filter by version
            </label>
            <select
              id="api-filter-version"
              value={versionFilter}
              onChange={(e) => setVersionFilter(e.target.value)}
              className="px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Versions</option>
              {allVersions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          {/* Split Explorer: Endpoint List + Interactive Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-6 items-start">
            <div className="rounded-[24px] glass-surface divide-y divide-slate-200/60 dark:divide-white/10 overflow-hidden">
              {filtered.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No endpoints match the current filter.
                </div>
              ) : (
                filtered.map((ep) => {
                  const isSelected = ep.id === activeEndpoint?.id;
                  const proj = projectMap.get(ep.projectId);
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => {
                        onSelectEndpoint(ep.id);
                        setLastExecution(null);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors ${
                        isSelected
                          ? 'bg-[var(--accent-soft)]'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-mono font-semibold ${METHOD_COLORS[ep.method]}`}>
                          {ep.method}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {ep.version} · {ep.sourceEngine}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 break-all">
                        {ep.path}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                        {ep.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {proj?.name}
                        {ep.deprecated ? ' · Deprecated' : ''}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            {/* Endpoint Detail, Schema Tree, Code Examples & Live Console */}
            {activeEndpoint && (
              <div className="rounded-[28px] glass-surface p-6 space-y-6 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200/60 dark:border-white/10">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{projectMap.get(activeEndpoint.projectId)?.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{activeEndpoint.version}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{activeEndpoint.sourceOrigin}</span>
                      <span aria-hidden="true">·</span>
                      <span>Auth: {activeEndpoint.auth}</span>
                    </div>
                    <h2 className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 break-all">
                      <span className={`mr-2.5 ${METHOD_COLORS[activeEndpoint.method]}`}>
                        {activeEndpoint.method}
                      </span>
                      {activeEndpoint.path}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {activeEndpoint.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <BookmarkCollectionPicker
                      item={{
                        kind: 'api',
                        targetId: activeEndpoint.id,
                        projectId: activeEndpoint.projectId,
                        projectName:
                          projectMap.get(activeEndpoint.projectId)?.name ??
                          activeEndpoint.projectId,
                        version: activeEndpoint.version,
                        title: `${activeEndpoint.method} ${activeEndpoint.path}`,
                        subtitle: `${
                          projectMap.get(activeEndpoint.projectId)?.name ??
                          activeEndpoint.projectId
                        } · ${activeEndpoint.version}`,
                      }}
                      {...bookmarkController}
                    />
                    {activeEndpoint.relatedDocId && (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateDoc(activeEndpoint.relatedDocId!, activeEndpoint.projectId)
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
                      >
                        Open module docs
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Parameters Table */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                    Parameters ({activeEndpoint.params.length})
                  </h3>
                  {activeEndpoint.params.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      This endpoint requires no query or header parameters.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="py-2.5 px-3 font-medium">Name</th>
                            <th className="py-2.5 px-3 font-medium">Location</th>
                            <th className="py-2.5 px-3 font-medium">Type</th>
                            <th className="py-2.5 px-3 font-medium">Test Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {activeEndpoint.params.map((p) => (
                            <tr key={p.name}>
                              <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100">
                                {p.name}
                                {p.required && (
                                  <span className="ml-1 text-red-600 dark:text-red-400">*</span>
                                )}
                                <span className="block font-sans font-normal text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {p.description}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                                {p.in}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                                {p.type}
                              </td>
                              <td className="py-2.5 px-3">
                                <input
                                  type="text"
                                  aria-label={`Test value for ${p.name}`}
                                  value={paramValues[`${activeEndpoint.id}:${p.name}`] ?? p.example}
                                  onChange={(e) =>
                                    setParamValues((prev) => ({
                                      ...prev,
                                      [`${activeEndpoint.id}:${p.name}`]: e.target.value,
                                    }))
                                  }
                                  className="w-full max-w-[180px] px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Multi-Language Copy-Ready Code Snippets (cURL, Python, TypeScript, Go, JavaScript) */}
                <section
                  aria-label="Client code snippets"
                  data-testid="api-code-snippets"
                  className="space-y-3 pt-1 scroll-mt-24"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Code2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        Multi-Language Code Snippets
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        role="tablist"
                        aria-label="Snippet language"
                        className="flex flex-wrap items-center gap-0.5 p-0.5 rounded-2xl sm:rounded-full glass-inset max-w-full"
                      >
                        {SNIPPET_LANGUAGES.map((lang) => {
                          const isActive = snippetLang === lang.id;
                          return (
                            <button
                              key={lang.id}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              data-testid={`api-snippet-tab-${lang.id}`}
                              onClick={() => {
                                setSnippetLang(lang.id);
                                setCopiedSnippet(false);
                              }}
                              className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                                isActive
                                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {lang.label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={handleCopySnippet}
                        data-testid="api-snippet-copy"
                        aria-label={`Copy ${
                          SNIPPET_LANGUAGES.find((l) => l.id === snippetLang)?.label ?? snippetLang
                        } code snippet`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
                      >
                        {copiedSnippet ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy Snippet
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] overflow-hidden">
                    <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        {SNIPPET_LANGUAGES.find((l) => l.id === snippetLang)?.label} ·{' '}
                        {SNIPPET_LANGUAGES.find((l) => l.id === snippetLang)?.runtimeNote} · Live params
                      </span>
                      {resolvedRequest && (
                        <span className="truncate max-w-full text-slate-600 dark:text-slate-300">
                          {resolvedRequest.method} {resolvedRequest.fullUrl}
                        </span>
                      )}
                    </div>
                    <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto text-slate-800 dark:text-slate-200">
                      <code data-testid="api-snippet-code">{activeSnippet}</code>
                    </pre>
                  </div>
                </section>

                {/* Interactive JSON Response Schema Tree with Mock Status Code Tabs (200, 400, 500) */}
                {activeMockResponse && (
                  <section
                    aria-label="Response schema tree"
                    data-testid="response-schema-panel"
                    className="space-y-3 pt-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Braces className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          Response Schema & Mock Payloads
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          role="tablist"
                          aria-label="Mock HTTP status codes"
                          className="inline-flex items-center p-0.5 rounded-full glass-inset"
                        >
                          {(['200', '400', '500'] as const).map((code) => {
                            const isSelected = mockStatusTab === code;
                            const label =
                              code === '200'
                                ? `${activeEndpoint.responseStatus >= 200 && activeEndpoint.responseStatus < 300 ? activeEndpoint.responseStatus : 200} OK`
                                : code === '400'
                                ? '400 Error'
                                : '500 Fault';
                            return (
                              <button
                                key={code}
                                type="button"
                                role="tab"
                                aria-selected={isSelected}
                                data-testid={`mock-status-tab-${code}`}
                                onClick={() => setMockStatusTab(code)}
                                className={`px-3 py-1 text-xs font-mono font-semibold rounded-full m3-interactive whitespace-nowrap ${
                                  isSelected
                                    ? `bg-white dark:bg-slate-800 shadow-xs ${STATUS_BADGE_COLORS[code]}`
                                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="inline-flex items-center p-0.5 rounded-full glass-inset">
                          {(['tree', 'raw'] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              data-testid={`schema-view-${mode}`}
                              onClick={() => setSchemaDisplayMode(mode)}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-full m3-interactive whitespace-nowrap ${
                                schemaDisplayMode === mode
                                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {mode === 'tree' ? 'Schema Tree' : 'Raw JSON'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] overflow-hidden">
                      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <span
                          data-testid="mock-status-label"
                          className={`font-semibold ${getStatusColorClass(activeMockResponse.status)}`}
                        >
                          HTTP {activeMockResponse.status} {activeMockResponse.statusText} · application/json
                        </span>
                        <span className="font-sans text-slate-500 dark:text-slate-400 truncate">
                          {activeMockResponse.description}
                        </span>
                      </div>
                      <div className="p-4">
                        {schemaDisplayMode === 'tree' ? (
                          <JsonSchemaTree
                            data={activeMockResponse.body}
                            rootLabel={`response_${activeMockResponse.status}`}
                            defaultExpandDepth={3}
                            testIdPrefix="response-schema-tree"
                          />
                        ) : (
                          <pre className="text-xs font-mono leading-relaxed overflow-x-auto text-slate-800 dark:text-slate-200">
                            <code data-testid="response-schema-raw">{activeMockResponse.rawJson}</code>
                          </pre>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                {/* Interactive Live Testing Console */}
                <section
                  aria-label="Interactive live testing console"
                  data-testid="live-testing-console"
                  className="pt-4 border-t border-slate-200/60 dark:border-white/10 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Terminal className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        Interactive Live Testing Console
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="console-simulate-mode" className="sr-only">
                        Response scenario
                      </label>
                      <select
                        id="console-simulate-mode"
                        data-testid="console-simulate-select"
                        value={consoleSimulateStatus}
                        onChange={(e) =>
                          setConsoleSimulateStatus(e.target.value as 'auto' | MockStatusCode)
                        }
                        className="px-2.5 py-1.5 text-xs font-mono rounded-full glass-inset text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      >
                        <option value="auto">Live Validation (Auto)</option>
                        <option value="200">Simulate 200 Success</option>
                        <option value="400">Simulate 400 Bad Request</option>
                        <option value="500">Simulate 500 Server Fault</option>
                      </select>

                      <button
                        type="button"
                        onClick={handleExecuteConsole}
                        data-testid="console-execute-btn"
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Execute Request
                      </button>
                    </div>
                  </div>

                  {/* Live Resolved URL Bar */}
                  {resolvedRequest && (
                    <div className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] flex items-center gap-2.5 text-xs font-mono overflow-x-auto">
                      <span className={`font-bold shrink-0 ${METHOD_COLORS[activeEndpoint.method]}`}>
                        {activeEndpoint.method}
                      </span>
                      <span className="text-slate-800 dark:text-slate-200 truncate">
                        {resolvedRequest.fullUrl}
                      </span>
                    </div>
                  )}

                  {/* Request Auth, Custom Headers & Editable JSON Body */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    <div className="space-y-3">
                      {!activeEndpoint.auth.toLowerCase().includes('mtls') && (
                        <div className="space-y-1">
                          <label
                            htmlFor="console-auth-token"
                            className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                          >
                            Authorization Bearer Token
                          </label>
                          <input
                            id="console-auth-token"
                            type="text"
                            value={consoleAuthToken}
                            onChange={(e) => setConsoleAuthToken(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                          />
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            Custom Request Headers
                          </span>
                          <button
                            type="button"
                            onClick={handleAddCustomHeader}
                            data-testid="console-add-header"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                          >
                            <Plus className="w-3 h-3" />
                            Add Header
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {consoleCustomHeaders.map((hdr, idx) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <input
                                type="text"
                                placeholder="Header-Name"
                                aria-label={`Custom header name ${idx + 1}`}
                                value={hdr.key}
                                onChange={(e) =>
                                  handleUpdateCustomHeader(idx, 'key', e.target.value)
                                }
                                className="w-2/5 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100"
                              />
                              <input
                                type="text"
                                placeholder="Value"
                                aria-label={`Custom header value ${idx + 1}`}
                                value={hdr.value}
                                onChange={(e) =>
                                  handleUpdateCustomHeader(idx, 'value', e.target.value)
                                }
                                className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomHeader(idx)}
                                aria-label={`Remove header ${hdr.key || idx + 1}`}
                                className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Editable Request JSON Body */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="console-body-editor"
                          className="text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Request Body (JSON)
                        </label>
                        {activeEndpoint.requestExample && (
                          <button
                            type="button"
                            onClick={() =>
                              setConsoleBodyByEndpoint((prev) => ({
                                ...prev,
                                [activeEndpoint.id]: activeEndpoint.requestExample ?? '',
                              }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-[var(--accent)]"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reset body
                          </button>
                        )}
                      </div>
                      <textarea
                        id="console-body-editor"
                        data-testid="console-body-input"
                        rows={6}
                        spellCheck={false}
                        disabled={!['POST', 'PUT', 'PATCH'].includes(activeEndpoint.method)}
                        placeholder={
                          ['POST', 'PUT', 'PATCH'].includes(activeEndpoint.method)
                            ? '{ "key": "value" }'
                            : `${activeEndpoint.method} requests do not carry a JSON body.`
                        }
                        value={
                          ['POST', 'PUT', 'PATCH'].includes(activeEndpoint.method)
                            ? activeBodyText
                            : ''
                        }
                        onChange={(e) =>
                          setConsoleBodyByEndpoint((prev) => ({
                            ...prev,
                            [activeEndpoint.id]: e.target.value,
                          }))
                        }
                        className="w-full p-3 text-xs font-mono leading-relaxed rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                    </div>
                  </div>

                  {/* Validation Error Banner */}
                  {lastExecution && !lastExecution.ok && (
                    <div
                      role="alert"
                      data-testid="console-validation-error"
                      className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-700 dark:text-red-300"
                    >
                      {lastExecution.validationError}
                    </div>
                  )}

                  {/* Live Console Response Inspector */}
                  {lastExecution && lastExecution.ok && (
                    <div
                      data-testid="console-response-panel"
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] overflow-hidden"
                    >
                      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            data-testid="console-response-status"
                            className={`font-bold ${getStatusColorClass(lastExecution.status)}`}
                          >
                            HTTP {lastExecution.status} {lastExecution.statusText}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-400">
                            {lastExecution.latencyMs}ms
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-400">
                            {lastExecution.sizeBytes} B
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {lastExecution.executedAt}
                          </span>
                        </div>

                        <div className="inline-flex items-center p-0.5 rounded-full glass-inset font-sans">
                          {(['tree', 'raw', 'headers'] as const).map((tab) => (
                            <button
                              key={tab}
                              type="button"
                              data-testid={`console-output-tab-${tab}`}
                              onClick={() => setConsoleOutputTab(tab)}
                              className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full capitalize ${
                                consoleOutputTab === tab
                                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {tab === 'tree' ? 'Tree' : tab === 'raw' ? 'Raw JSON' : 'Headers'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-4">
                        {consoleOutputTab === 'tree' ? (
                          <JsonSchemaTree
                            data={lastExecution.body}
                            rootLabel={`http_${lastExecution.status}`}
                            defaultExpandDepth={3}
                            testIdPrefix="console-response-tree"
                          />
                        ) : consoleOutputTab === 'raw' ? (
                          <pre className="text-xs font-mono leading-relaxed overflow-x-auto text-slate-800 dark:text-slate-200">
                            <code>{lastExecution.rawJson}</code>
                          </pre>
                        ) : (
                          <div
                            data-testid="console-response-headers"
                            className="space-y-3 text-xs font-mono"
                          >
                            <div>
                              <p className="text-[11px] font-sans font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                                Response Headers
                              </p>
                              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                                {Object.entries(lastExecution.responseHeaders).map(([k, v]) => (
                                  <div key={k} className="px-3 py-1.5 flex justify-between gap-4">
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                      {k}
                                    </span>
                                    <span className="text-slate-600 dark:text-slate-400 break-all text-right">
                                      {v}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                            <div>
                              <p className="text-[11px] font-sans font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                                Sent Request Headers
                              </p>
                              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                                {Object.entries(lastExecution.requestHeaders).map(([k, v]) => (
                                  <div key={k} className="px-3 py-1.5 flex justify-between gap-4">
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                      {k}
                                    </span>
                                    <span className="text-slate-600 dark:text-slate-400 break-all text-right">
                                      {v}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Recent Console Execution History */}
                  {executionHistory.length > 0 && (
                    <div
                      data-testid="console-history"
                      className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400"
                    >
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Recent runs ({executionHistory.length}):
                      </span>
                      {executionHistory.map((item, idx) => (
                        <button
                          key={`${item.executedAt}-${idx}`}
                          type="button"
                          onClick={() => setLastExecution(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-inset font-mono tabular-nums hover:bg-white/80 dark:hover:bg-white/10"
                        >
                          <span className={`font-semibold ${getStatusColorClass(item.status)}`}>
                            {item.status}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">{item.method}</span>
                          <span>{item.latencyMs}ms</span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
