import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  Lock,
  Search,
  Server,
} from 'lucide-react';
import type { ApiEndpoint, ProjectRepo } from '../types/docs';
import { buildOpenApiDocument, formatOpenApiAsYaml } from '../utils/apiSpecBuilders';
import { JsonSchemaTree } from './JsonSchemaTree';

interface OpenApiSpecViewerProps {
  endpoints: ApiEndpoint[];
  projects: ProjectRepo[];
  onTryInConsole: (endpointId: string) => void;
}

const METHOD_TEXT: Record<string, string> = {
  get: 'text-emerald-700 dark:text-emerald-400',
  post: 'text-blue-700 dark:text-blue-400',
  put: 'text-amber-700 dark:text-amber-400',
  patch: 'text-amber-700 dark:text-amber-400',
  delete: 'text-red-700 dark:text-red-400',
};

export function OpenApiSpecViewer({
  endpoints,
  projects,
  onTryInConsole,
}: OpenApiSpecViewerProps) {
  const [subTab, setSubTab] = useState<'paths' | 'schemas' | 'raw'>('paths');
  const [rawFormat, setRawFormat] = useState<'json' | 'yaml'>('json');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedOps, setExpandedOps] = useState<Set<string>>(() => {
    const first = endpoints[0];
    return first ? new Set([`${first.method.toLowerCase()}:${first.path}`]) : new Set();
  });
  const [selectedSchemaName, setSelectedSchemaName] = useState<string>('');
  const [copiedRaw, setCopiedRaw] = useState(false);

  const openApiDoc = useMemo(
    () => buildOpenApiDocument(endpoints, projects),
    [endpoints, projects]
  );

  const flattenedOperations = useMemo(() => {
    const rows: Array<{
      key: string;
      path: string;
      method: string;
      op: (typeof openApiDoc.paths)[string][string];
    }> = [];
    for (const [path, methods] of Object.entries(openApiDoc.paths)) {
      for (const [method, op] of Object.entries(methods)) {
        rows.push({ key: `${method}:${path}`, path, method, op });
      }
    }
    return rows;
  }, [openApiDoc]);

  const filteredOps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return flattenedOperations;
    return flattenedOperations.filter(
      (r) =>
        r.path.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q) ||
        r.op.summary.toLowerCase().includes(q) ||
        r.op.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [flattenedOperations, searchQuery]);

  const schemaEntries = useMemo(
    () => Object.entries(openApiDoc.components.schemas),
    [openApiDoc]
  );

  const activeSchemaName =
    selectedSchemaName && openApiDoc.components.schemas[selectedSchemaName]
      ? selectedSchemaName
      : schemaEntries[0]?.[0] ?? '';

  const rawText = useMemo(
    () =>
      rawFormat === 'json'
        ? JSON.stringify(openApiDoc, null, 2)
        : formatOpenApiAsYaml(openApiDoc),
    [openApiDoc, rawFormat]
  );

  const toggleOp = (key: string) => {
    setExpandedOps((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleCopySpec = async () => {
    try {
      await navigator.clipboard.writeText(rawText);
      setCopiedRaw(true);
      window.setTimeout(() => setCopiedRaw(false), 1800);
    } catch {
      const el = document.createElement('textarea');
      el.value = rawText;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedRaw(true);
      window.setTimeout(() => setCopiedRaw(false), 1800);
    }
  };

  const handleDownloadSpec = () => {
    const ext = rawFormat === 'json' ? 'json' : 'yaml';
    const mime = rawFormat === 'json' ? 'application/json' : 'application/yaml';
    const blob = new Blob([rawText], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `docatlas-openapi-3.1.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div data-testid="openapi-viewer" className="space-y-5">
      {/* Specification Header Card */}
      <div className="p-5 rounded-[24px] glass-surface space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-[var(--accent)]">
                OpenAPI {openApiDoc.openapi}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                v{openApiDoc.info.version}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {flattenedOperations.length} operations · {schemaEntries.length} schemas
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {openApiDoc.info.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-3xl">
              {openApiDoc.info.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="OpenAPI viewer sections"
              className="inline-flex items-center p-1 rounded-full glass-inset"
            >
              {(
                [
                  { id: 'paths', label: 'Paths & Operations' },
                  { id: 'schemas', label: 'Component Schemas' },
                  { id: 'raw', label: 'Raw Spec' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={subTab === tab.id}
                  data-testid={`openapi-tab-${tab.id}`}
                  onClick={() => setSubTab(tab.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                    subTab === tab.id
                      ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleDownloadSpec}
              data-testid="openapi-download-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download .{rawFormat}
            </button>
          </div>
        </div>

        {/* Servers & Security Schemes Metadata Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-200/60 dark:border-white/10 text-xs">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Server className="w-3.5 h-3.5 text-[var(--accent)]" />
              Servers
            </p>
            {openApiDoc.servers.map((srv) => (
              <p key={srv.url} className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                {srv.url} <span className="font-sans">· {srv.description}</span>
              </p>
            ))}
          </div>
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Lock className="w-3.5 h-3.5 text-[var(--accent)]" />
              Security Schemes
            </p>
            {Object.entries(openApiDoc.components.securitySchemes).map(([name, cfg]) => (
              <p key={name} className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                {name}{' '}
                <span className="font-sans">
                  · {cfg.type}
                  {cfg.bearerFormat ? ` (${cfg.bearerFormat})` : ''}
                </span>
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Tab 1: Paths & Operations Accordion */}
      {subTab === 'paths' && (
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter OpenAPI paths, tags, or methods..."
              aria-label="Filter OpenAPI operations"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <div className="space-y-2.5">
            {filteredOps.map(({ key, path, method, op }) => {
              const isOpen = expandedOps.has(key);
              const successEntry = Object.entries(op.responses).find(([code]) =>
                code.startsWith('2')
              );
              return (
                <div
                  key={key}
                  data-testid={`openapi-op-${op['x-docatlas-endpoint-id']}`}
                  className="rounded-[20px] glass-surface overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleOp(key)}
                      aria-expanded={isOpen}
                      className="flex items-center gap-3 text-left min-w-0 flex-1 focus:outline-none"
                    >
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span
                        className={`text-xs font-mono font-bold uppercase w-14 shrink-0 ${
                          METHOD_TEXT[method] ?? 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {method}
                      </span>
                      <span className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {path}
                      </span>
                      <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 truncate">
                        · {op.summary}
                      </span>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {op.tags[0]} · {op['x-docatlas-version']}
                      </span>
                      <button
                        type="button"
                        onClick={() => onTryInConsole(op['x-docatlas-endpoint-id'])}
                        data-testid={`openapi-try-${op['x-docatlas-endpoint-id']}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
                      >
                        Try in Console
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="px-5 pb-5 pt-3 border-t border-slate-200/60 dark:border-white/10 space-y-4">
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {op.description}
                      </p>

                      {op.parameters.length > 0 && (
                        <div className="space-y-1.5">
                          <h4 className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            Parameters ({op.parameters.length})
                          </h4>
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                            {op.parameters.map((p) => (
                              <div
                                key={`${p.in}:${p.name}`}
                                className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 font-mono">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {p.name}
                                    {p.required && <span className="text-red-500 ml-0.5">*</span>}
                                  </span>
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    in {p.in} · {p.schema.type}
                                  </span>
                                </div>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {p.description}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {op.requestBody && (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] p-3.5 space-y-2">
                            <h4 className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              Request Body (application/json)
                            </h4>
                            <JsonSchemaTree
                              data={op.requestBody.content['application/json'].example}
                              rootLabel="requestBody"
                              testIdPrefix={`openapi-req-${op['x-docatlas-endpoint-id']}`}
                            />
                          </div>
                        )}

                        {successEntry && (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] p-3.5 space-y-2">
                            <h4 className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              Response HTTP {successEntry[0]} (application/json)
                            </h4>
                            <JsonSchemaTree
                              data={successEntry[1].content['application/json'].example ?? {}}
                              rootLabel={`response_${successEntry[0]}`}
                              testIdPrefix={`openapi-res-${op['x-docatlas-endpoint-id']}`}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Component Schemas Browser */}
      {subTab === 'schemas' && (
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-5 items-start">
          <div className="rounded-[20px] glass-surface divide-y divide-slate-200/60 dark:divide-white/10 overflow-hidden">
            {schemaEntries.map(([name]) => (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedSchemaName(name)}
                className={`w-full text-left px-4 py-3 text-xs font-mono transition-colors ${
                  activeSchemaName === name
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                {name}
              </button>
            ))}
          </div>

          {activeSchemaName && (
            <div className="rounded-[22px] glass-surface p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-white/10">
                <h3 className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100">
                  #/components/schemas/{activeSchemaName}
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  JSON Schema 2020-12
                </span>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120]">
                <JsonSchemaTree
                  data={openApiDoc.components.schemas[activeSchemaName]}
                  rootLabel={activeSchemaName}
                  defaultExpandDepth={4}
                  testIdPrefix="openapi-schema-tree"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Raw OpenAPI JSON / YAML */}
      {subTab === 'raw' && (
        <div className="rounded-[22px] glass-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <FileCode2 className="w-4 h-4 text-[var(--accent)]" />
              <span>openapi-3.1.{rawFormat}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center p-0.5 rounded-full glass-inset">
                {(['json', 'yaml'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    data-testid={`openapi-raw-${fmt}`}
                    onClick={() => setRawFormat(fmt)}
                    className={`px-3 py-1 text-xs font-mono font-semibold uppercase rounded-full m3-interactive ${
                      rawFormat === fmt
                        ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopySpec}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive"
              >
                {copiedRaw ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Spec
                  </>
                )}
              </button>
            </div>
          </div>
          <pre
            data-testid="openapi-raw-code"
            className="p-4 text-xs font-mono leading-relaxed max-h-[540px] overflow-auto bg-slate-50 dark:bg-[#0b1120] text-slate-800 dark:text-slate-200"
          >
            <code>{rawText}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
