import { useMemo, useState } from 'react';
import { Check, Code2, Copy, Play, Search, Share2 } from 'lucide-react';
import {
  GRAPH_API_OPERATIONS,
  GRAPH_API_TYPES,
  buildGraphApiSdl,
  executeGraphApiQuery,
  type GraphOperationSpec,
  type GraphQueryExecutionResult,
} from '../utils/apiSpecBuilders';
import { JsonSchemaTree } from './JsonSchemaTree';

const KIND_COLOR: Record<GraphOperationSpec['kind'], string> = {
  query: 'text-emerald-700 dark:text-emerald-400',
  mutation: 'text-blue-700 dark:text-blue-400',
  subscription: 'text-amber-700 dark:text-amber-400',
};

function stripTypeModifiers(typeName: string): string {
  return typeName.replace(/[[\]!]/g, '');
}

export function GraphApiViewer() {
  const [viewMode, setViewMode] = useState<'playground' | 'sdl'>('playground');
  const [schemaSearch, setSchemaSearch] = useState('');
  const [selectedOpId, setSelectedOpId] = useState<string>(GRAPH_API_OPERATIONS[0].id);
  const [selectedTypeName, setSelectedTypeName] = useState<string>('MeshCluster');

  const activeOp =
    GRAPH_API_OPERATIONS.find((o) => o.id === selectedOpId) ?? GRAPH_API_OPERATIONS[0];

  const [queryText, setQueryText] = useState<string>(activeOp.sampleQuery);
  const [variablesText, setVariablesText] = useState<string>(activeOp.sampleVariables);
  const [resultView, setResultView] = useState<'tree' | 'raw'>('tree');
  const [lastResult, setLastResult] = useState<GraphQueryExecutionResult>(() =>
    executeGraphApiQuery(activeOp.sampleQuery, activeOp.sampleVariables)
  );
  const [copiedQuery, setCopiedQuery] = useState(false);

  const sdlText = useMemo(() => buildGraphApiSdl(), []);
  const typeMap = useMemo(
    () => new Map(GRAPH_API_TYPES.map((t) => [t.name, t])),
    []
  );

  const filteredOps = useMemo(() => {
    const q = schemaSearch.trim().toLowerCase();
    if (!q) return GRAPH_API_OPERATIONS;
    return GRAPH_API_OPERATIONS.filter(
      (op) =>
        op.name.toLowerCase().includes(q) ||
        op.summary.toLowerCase().includes(q) ||
        op.returnType.toLowerCase().includes(q)
    );
  }, [schemaSearch]);

  const filteredTypes = useMemo(() => {
    const q = schemaSearch.trim().toLowerCase();
    if (!q) return GRAPH_API_TYPES;
    return GRAPH_API_TYPES.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.fields?.some((f) => f.name.toLowerCase().includes(q))
    );
  }, [schemaSearch]);

  const activeType = typeMap.get(selectedTypeName) ?? GRAPH_API_TYPES[0];

  const handleSelectOperation = (op: GraphOperationSpec) => {
    setSelectedOpId(op.id);
    setQueryText(op.sampleQuery);
    setVariablesText(op.sampleVariables);
    const bareReturn = stripTypeModifiers(op.returnType);
    if (typeMap.has(bareReturn)) {
      setSelectedTypeName(bareReturn);
    }
    setLastResult(executeGraphApiQuery(op.sampleQuery, op.sampleVariables));
  };

  const handleExecute = () => {
    setLastResult(executeGraphApiQuery(queryText, variablesText));
  };

  const handleCopyQuery = async () => {
    try {
      await navigator.clipboard.writeText(queryText);
      setCopiedQuery(true);
      window.setTimeout(() => setCopiedQuery(false), 1800);
    } catch {
      const temp = document.createElement('textarea');
      temp.value = queryText;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      setCopiedQuery(true);
      window.setTimeout(() => setCopiedQuery(false), 1800);
    }
  };

  return (
    <div data-testid="graphapi-viewer" className="space-y-5">
      {/* Graph API Header Bar */}
      <div className="p-5 rounded-[24px] glass-surface flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--accent)]">
              <Share2 className="w-3.5 h-3.5" />
              GraphQL / Graph API
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">https://api.docatlas.dev/graphql</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {GRAPH_API_OPERATIONS.length} operations · {GRAPH_API_TYPES.length} types
            </span>
          </div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
            DocAtlas Federated Graph API Explorer
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Inspect federated GraphQL types, follow nested return schemas, and execute live queries and mutations with JSON variables.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Graph API views"
          className="inline-flex items-center p-1 rounded-full glass-inset shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'playground'}
            data-testid="graph-tab-playground"
            onClick={() => setViewMode('playground')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
              viewMode === 'playground'
                ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Schema & Playground
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'sdl'}
            data-testid="graph-tab-sdl"
            onClick={() => setViewMode('sdl')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
              viewMode === 'sdl'
                ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            GraphQL SDL
          </button>
        </div>
      </div>

      {viewMode === 'sdl' ? (
        <div className="rounded-[22px] glass-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-800 dark:text-slate-100">
              <Code2 className="w-4 h-4 text-[var(--accent)]" />
              schema.graphql
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Federation v2 · 4 subgraphs
            </span>
          </div>
          <pre
            data-testid="graph-sdl-code"
            className="p-4 text-xs font-mono leading-relaxed max-h-[540px] overflow-auto bg-slate-50 dark:bg-[#0b1120] text-slate-800 dark:text-slate-200"
          >
            <code>{sdlText}</code>
          </pre>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[310px_1fr] gap-5 items-start">
          {/* Left Column: Operations & Types Schema Explorer */}
          <div className="rounded-[22px] glass-surface p-4 space-y-4">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={schemaSearch}
                onChange={(e) => setSchemaSearch(e.target.value)}
                placeholder="Filter operations or types..."
                aria-label="Filter Graph API schema"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">
                Operations ({filteredOps.length})
              </h3>
              <div className="space-y-1">
                {filteredOps.map((op) => {
                  const isSelected = op.id === activeOp.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      data-testid={`graph-op-${op.name}`}
                      onClick={() => handleSelectOperation(op)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors ${
                        isSelected
                          ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent-border)]'
                          : 'hover:bg-slate-100/70 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className={`font-semibold uppercase ${KIND_COLOR[op.kind]}`}>
                          {op.kind}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {op.returnType}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {op.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 line-clamp-1">
                        {op.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 space-y-1.5">
              <h3 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">
                Graph Types ({filteredTypes.length})
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {filteredTypes.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    data-testid={`graph-type-btn-${t.name}`}
                    onClick={() => setSelectedTypeName(t.name)}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded-full m3-interactive ${
                      activeType.name === t.name
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-semibold'
                        : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Live Graph Query Console + Type Inspector */}
          <div className="space-y-5 min-w-0">
            {/* Live Executable Query & Variables Console */}
            <div className="rounded-[24px] glass-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/60 dark:border-white/10">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className={`font-semibold uppercase ${KIND_COLOR[activeOp.kind]}`}>
                      {activeOp.kind}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {activeOp.name}
                    </span>
                    <span className="text-slate-400">→</span>
                    <button
                      type="button"
                      onClick={() => {
                        const bare = stripTypeModifiers(activeOp.returnType);
                        if (typeMap.has(bare)) setSelectedTypeName(bare);
                      }}
                      className="text-[var(--accent)] hover:underline"
                    >
                      {activeOp.returnType}
                    </button>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {activeOp.description}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyQuery}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
                  >
                    {copiedQuery ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Query
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleExecute}
                    data-testid="graph-execute-btn"
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Execute Graph Query
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Query & Variables Editors */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="graph-query-editor"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Operation Document (GraphQL)
                    </label>
                    <textarea
                      id="graph-query-editor"
                      data-testid="graph-query-input"
                      rows={9}
                      spellCheck={false}
                      value={queryText}
                      onChange={(e) => setQueryText(e.target.value)}
                      className="w-full p-3 text-xs font-mono leading-relaxed rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="graph-variables-editor"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Query Variables (JSON)
                    </label>
                    <textarea
                      id="graph-variables-editor"
                      data-testid="graph-variables-input"
                      rows={4}
                      spellCheck={false}
                      value={variablesText}
                      onChange={(e) => setVariablesText(e.target.value)}
                      className="w-full p-3 text-xs font-mono leading-relaxed rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                  </div>
                </div>

                {/* Live Graph Response Pane */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] overflow-hidden flex flex-col">
                  <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span
                      className={
                        lastResult.ok
                          ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                          : 'font-semibold text-red-600 dark:text-red-400'
                      }
                    >
                      {lastResult.ok
                        ? `200 OK · ${lastResult.latencyMs}ms · complexity ${lastResult.complexityScore}`
                        : 'Validation Error'}
                    </span>

                    <div className="inline-flex items-center p-0.5 rounded-full glass-inset">
                      {(['tree', 'raw'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setResultView(mode)}
                          className={`px-2.5 py-0.5 text-[11px] font-sans font-semibold rounded-full capitalize ${
                            resultView === mode
                              ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {mode === 'tree' ? 'Tree' : 'Raw JSON'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 flex-1 overflow-auto max-h-[340px]">
                    {!lastResult.ok ? (
                      <p
                        role="alert"
                        data-testid="graph-validation-error"
                        className="text-xs font-medium text-red-600 dark:text-red-400"
                      >
                        {lastResult.validationError}
                      </p>
                    ) : resultView === 'tree' ? (
                      <JsonSchemaTree
                        data={lastResult.response}
                        rootLabel="graphqlResponse"
                        defaultExpandDepth={4}
                        testIdPrefix="graph-response-tree"
                      />
                    ) : (
                      <pre className="text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200">
                        <code data-testid="graph-response-raw">{lastResult.rawJson}</code>
                      </pre>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Type Definition Inspector */}
            <div
              data-testid="graph-type-inspector"
              className="rounded-[22px] glass-surface p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-white/10">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="text-slate-500 dark:text-slate-400">
                      {activeType.kind.toLowerCase()}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {activeType.name}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {activeType.description}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Subgraph: {activeType.projectId}
                </span>
              </div>

              {activeType.kind === 'ENUM' ? (
                <div className="divide-y divide-slate-200/60 dark:divide-white/10 text-xs">
                  {activeType.enumValues?.map((ev) => (
                    <div key={ev.name} className="py-2 flex items-baseline justify-between gap-4">
                      <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                        {ev.name}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400 text-right">
                        {ev.description}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="divide-y divide-slate-200/60 dark:divide-white/10 text-xs">
                  {activeType.fields?.map((field) => {
                    const bare = stripTypeModifiers(field.type);
                    const isNavigableType = typeMap.has(bare);
                    return (
                      <div
                        key={field.name}
                        className="py-2 flex flex-wrap items-baseline justify-between gap-3"
                      >
                        <div className="flex items-center gap-2 font-mono">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {field.name}
                          </span>
                          <span className="text-slate-400">:</span>
                          {isNavigableType ? (
                            <button
                              type="button"
                              onClick={() => setSelectedTypeName(bare)}
                              className="text-[var(--accent)] hover:underline font-medium"
                            >
                              {field.type}
                            </button>
                          ) : (
                            <span className="text-blue-700 dark:text-blue-400">{field.type}</span>
                          )}
                        </div>
                        <span className="text-slate-600 dark:text-slate-400">
                          {field.description}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
