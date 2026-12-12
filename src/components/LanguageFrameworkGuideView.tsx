import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Code2,
  Compass,
  Copy,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import type { ProjectRepo } from '../types/docs';
import {
  STACK_COLUMN_META,
  STACK_EDGES,
  STACK_NODES,
  STACK_USE_CASES,
  filterStackNodes,
  getConnectedStackContext,
  recommendStackPath,
  type StackCategory,
  type StackFilterCategory,
  type StackNode,
  type StackUseCaseId,
} from '../utils/stackGuideUtils';

interface LanguageFrameworkGuideViewProps {
  projects: ProjectRepo[];
  darkMode: boolean;
  onNavigateDoc: (docId: string, projectId: string) => void;
}

const CATEGORY_LABELS: Record<StackFilterCategory, string> = {
  all: 'All',
  language: 'Languages',
  framework: 'Frameworks',
  protocol: 'Protocols',
  'docs-engine': 'Doc Engines',
};

const CATEGORY_SINGULAR: Record<StackCategory, string> = {
  language: 'Language',
  framework: 'Framework & Runtime',
  protocol: 'Protocol & Contract',
  'docs-engine': 'Doc Toolchain',
};

const CATEGORY_SWATCH: Record<StackCategory, { stroke: string; dot: string }> = {
  language: { stroke: '#2563EB', dot: '#3B82F6' },
  framework: { stroke: '#059669', dot: '#10B981' },
  protocol: { stroke: '#D97706', dot: '#F59E0B' },
  'docs-engine': { stroke: '#7C3AED', dot: '#8B5CF6' },
};

export function LanguageFrameworkGuideView({
  projects,
  darkMode,
  onNavigateDoc,
}: LanguageFrameworkGuideViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('lang-go');
  const [activeUseCaseId, setActiveUseCaseId] = useState<StackUseCaseId | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<StackFilterCategory>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedSnippetId, setCopiedSnippetId] = useState<string | null>(null);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const nodeMap = useMemo(() => new Map(STACK_NODES.map((n) => [n.id, n])), []);

  const filteredNodes = useMemo(
    () =>
      filterStackNodes(STACK_NODES, {
        category: categoryFilter,
        query: searchQuery,
        projectId: projectFilter,
      }),
    [categoryFilter, searchQuery, projectFilter]
  );

  const filteredNodeIds = useMemo(
    () => new Set(filteredNodes.map((n) => n.id)),
    [filteredNodes]
  );

  const activePath = useMemo(
    () => (activeUseCaseId ? recommendStackPath(activeUseCaseId, STACK_NODES, STACK_EDGES) : null),
    [activeUseCaseId]
  );

  const selectedNode: StackNode = nodeMap.get(selectedNodeId) ?? STACK_NODES[0];

  const connectedContext = useMemo(
    () => getConnectedStackContext(selectedNode.id, STACK_NODES, STACK_EDGES),
    [selectedNode.id]
  );

  const hasActiveFilter =
    categoryFilter !== 'all' || projectFilter !== 'all' || searchQuery.trim().length > 0;

  const handleSelectUseCase = (useCaseId: StackUseCaseId | null) => {
    setActiveUseCaseId(useCaseId);
    if (useCaseId) {
      const rec = recommendStackPath(useCaseId, STACK_NODES, STACK_EDGES);
      if (rec && rec.orderedNodes.length > 0) {
        setSelectedNodeId(rec.orderedNodes[0].id);
      }
    }
  };

  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
  };

  const handleCopySnippet = async (node: StackNode) => {
    try {
      await navigator.clipboard.writeText(node.starterCode);
      setCopiedSnippetId(node.id);
      window.setTimeout(() => {
        setCopiedSnippetId((curr) => (curr === node.id ? null : curr));
      }, 1800);
    } catch {
      setCopiedSnippetId(node.id);
      window.setTimeout(() => {
        setCopiedSnippetId((curr) => (curr === node.id ? null : curr));
      }, 1800);
    }
  };

  const handleResetFilters = () => {
    setCategoryFilter('all');
    setProjectFilter('all');
    setSearchQuery('');
    setActiveUseCaseId(null);
  };

  const linkedProject = projectMap.get(selectedNode.linkedProjectId);

  return (
    <div className="space-y-6">
      {/* Page Header & Filter Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Language &amp; Framework Guide
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Interactive architecture map and engineering reference connecting DocAtlas languages, runtimes, wire contracts, and documentation toolchains.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter stack, runtime, syntax..."
              aria-label="Filter languages and frameworks"
              data-testid="stack-search-input"
              className="w-56 pl-8 pr-3 py-1.5 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <div
            role="group"
            aria-label="Filter stack layer"
            className="inline-flex items-center p-0.5 rounded-full glass-inset"
          >
            {(['all', 'language', 'framework', 'protocol', 'docs-engine'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Use-Case Architecture Path Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
            <Compass className="w-3.5 h-3.5 text-[var(--accent)]" />
            Highlight stack path:
          </span>
          <button
            type="button"
            onClick={() => handleSelectUseCase(null)}
            data-testid="stack-usecase-all"
            className={`px-3 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
              activeUseCaseId === null
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
            }`}
          >
            All Connections
          </button>
          {STACK_USE_CASES.map((uc) => (
            <button
              key={uc.id}
              type="button"
              onClick={() => handleSelectUseCase(uc.id)}
              data-testid={`stack-usecase-${uc.id}`}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                activeUseCaseId === uc.id
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                  : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
              }`}
            >
              {uc.title}
            </button>
          ))}
        </div>

        {(hasActiveFilter || activeUseCaseId) && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[var(--accent)] m3-interactive whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset view
          </button>
        )}
      </div>

      {/* Main Two-Column Workspace: Interactive Stack Diagram + Guide Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_368px] gap-6 items-start">
        {/* Interactive SVG Stack Architecture Canvas */}
        <section
          aria-label="Interactive language and framework architecture diagram"
          className="rounded-[28px] glass-surface overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>
              Click any language, framework, protocol, or doc toolchain to trace its full stack guide
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {filteredNodes.length}/{STACK_NODES.length} nodes · {STACK_EDGES.length} links
            </span>
          </div>

          {activePath && (
            <div
              data-testid="stack-active-path-banner"
              className="px-5 py-3 border-b border-slate-200/60 dark:border-white/10 bg-[var(--accent-soft)]/50 dark:bg-[var(--accent-soft)]/25 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-50">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span>{activePath.useCase.title}:</span>
                  {activePath.orderedNodes.map((stepNode, idx) => (
                    <span key={stepNode.id} className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectNode(stepNode.id)}
                        className={`underline-offset-2 hover:underline ${
                          selectedNode.id === stepNode.id
                            ? 'text-[var(--accent)] font-bold'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {stepNode.shortLabel}
                      </button>
                      {idx < activePath.orderedNodes.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                      )}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {activePath.useCase.rationale}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  onNavigateDoc(
                    activePath.useCase.primaryDocId,
                    activePath.useCase.primaryProjectId
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-white/85 dark:bg-slate-900/80 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-white/15 hover:border-[var(--accent)] m3-interactive whitespace-nowrap shrink-0"
              >
                Open Path Guide
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-x-auto p-4">
            <svg
              viewBox="0 0 1060 426"
              className="w-full h-auto min-w-[640px] lg:min-w-0"
              role="img"
              aria-label="Interactive language, framework, protocol, and documentation toolchain diagram"
              data-testid="stack-interactive-diagram"
            >
              <defs>
                <marker
                  id="stack-arrow-muted"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M 0 1 L 10 5 L 0 9 z"
                    fill={darkMode ? '#64748B' : '#94A3B8'}
                  />
                </marker>
                <marker
                  id="stack-arrow-active"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" style={{ fill: 'var(--accent)' }} />
                </marker>
              </defs>

              {/* 4 Architectural Layer Columns */}
              {STACK_COLUMN_META.map((col) => (
                <g key={col.category}>
                  <text
                    x={col.x}
                    y={24}
                    textAnchor="middle"
                    fill={darkMode ? '#94A3B8' : '#475569'}
                    fontSize="11.5"
                    fontWeight="600"
                    letterSpacing="0.02em"
                  >
                    {col.label}
                  </text>
                  <line
                    x1={col.x}
                    y1={38}
                    x2={col.x}
                    y2={406}
                    strokeDasharray="3 5"
                    stroke={darkMode ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.32)'}
                  />
                </g>
              ))}

              {/* Directed Connections */}
              {STACK_EDGES.map((edge) => {
                const from = nodeMap.get(edge.from);
                const to = nodeMap.get(edge.to);
                if (!from || !to) return null;

                const isInPath = activePath ? activePath.edgeIds.has(edge.id) : false;
                const isIncident = connectedContext.connectedEdgeIds.has(edge.id);
                const isEmphasized = activePath ? isInPath : isIncident;

                const x1 = from.x + 90;
                const y1 = from.y;
                const x2 = to.x - 94;
                const y2 = to.y;
                const midX = (x1 + x2) / 2;
                const pathD = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;

                const isHorizontal = Math.abs(y1 - y2) < 4;
                const labelX = midX;
                const labelY = isHorizontal ? y1 - 14 : (y1 + y2) / 2 - 8;
                const labelW = Math.max(60, edge.label.length * 5.8 + 14);

                const edgeOpacity = activePath
                  ? isInPath
                    ? 1
                    : 0.16
                  : isIncident
                  ? 1
                  : 0.36;

                return (
                  <g key={edge.id} style={{ opacity: edgeOpacity, transition: 'opacity 180ms ease' }}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isEmphasized ? 'var(--accent)' : darkMode ? '#64748B' : '#94A3B8'}
                      strokeWidth={isEmphasized ? 2.4 : 1.4}
                      strokeDasharray={
                        edge.kind === 'toolchain'
                          ? '5 3'
                          : edge.kind === 'contract'
                          ? '2 0'
                          : undefined
                      }
                      markerEnd={
                        isEmphasized ? 'url(#stack-arrow-active)' : 'url(#stack-arrow-muted)'
                      }
                    />
                    {isEmphasized && (
                      <g>
                        <rect
                          x={labelX - labelW / 2}
                          y={labelY - 10}
                          width={labelW}
                          height={16}
                          rx={8}
                          fill={darkMode ? '#0F172A' : '#FFFFFF'}
                          stroke={darkMode ? 'rgba(148,163,184,0.3)' : 'rgba(148,163,184,0.45)'}
                          strokeWidth="0.9"
                        />
                        <text
                          x={labelX}
                          y={labelY + 1}
                          textAnchor="middle"
                          fill={darkMode ? '#E2E8F0' : '#334155'}
                          fontSize="9.5"
                          fontWeight="600"
                        >
                          {edge.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Interactive Technology Nodes */}
              {STACK_NODES.map((node) => {
                const isSelected = node.id === selectedNode.id;
                const isInPath = activePath ? activePath.nodeIds.has(node.id) : false;
                const isConnected = connectedContext.connectedNodeIds.has(node.id);
                const matchesFilter = !hasActiveFilter || filteredNodeIds.has(node.id);

                let opacity = 1;
                if (!matchesFilter) {
                  opacity = 0.24;
                } else if (activePath) {
                  opacity = isInPath ? 1 : 0.32;
                } else if (!isConnected) {
                  opacity = 0.62;
                }

                const swatch = CATEGORY_SWATCH[node.category];
                const nodeWidth = 180;
                const nodeHeight = 58;
                const left = node.x - nodeWidth / 2;
                const top = node.y - nodeHeight / 2;

                const fill = isSelected
                  ? darkMode
                    ? 'rgba(30, 58, 138, 0.42)'
                    : 'rgba(239, 246, 255, 0.96)'
                  : isInPath
                  ? darkMode
                    ? 'rgba(30, 41, 59, 0.94)'
                    : 'rgba(248, 250, 252, 0.98)'
                  : darkMode
                  ? 'rgba(15, 23, 42, 0.84)'
                  : 'rgba(255, 255, 255, 0.92)';

                const stroke =
                  isSelected || isInPath
                    ? 'var(--accent)'
                    : darkMode
                    ? 'rgba(148, 163, 184, 0.28)'
                    : 'rgba(148, 163, 184, 0.45)';

                const stepIndex = activePath
                  ? activePath.orderedNodes.findIndex((n) => n.id === node.id)
                  : -1;

                return (
                  <g
                    key={node.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.name} (${CATEGORY_SINGULAR[node.category]}) -- ${node.role}`}
                    aria-pressed={isSelected}
                    data-testid={`stack-node-${node.id}`}
                    onClick={() => handleSelectNode(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectNode(node.id);
                      }
                    }}
                    style={{ cursor: 'pointer', opacity, transition: 'opacity 180ms ease' }}
                    className="focus:outline-none"
                  >
                    <rect
                      x={left}
                      y={top}
                      width={nodeWidth}
                      height={nodeHeight}
                      rx={14}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? 2.4 : isInPath ? 1.8 : 1.1}
                    />

                    {/* Subtle layer accent marker */}
                    <circle cx={left + 16} cy={node.y - 8} r={4} fill={swatch.dot} />

                    {/* Technology Title */}
                    <text
                      x={left + 27}
                      y={node.y - 4}
                      fill={darkMode ? '#F8FAFC' : '#0F172A'}
                      fontSize="12.5"
                      fontWeight="700"
                    >
                      {node.shortLabel}
                    </text>

                    {/* Version & Ecosystem Sub-label */}
                    <text
                      x={left + 13}
                      y={node.y + 15}
                      fill={darkMode ? '#94A3B8' : '#64748B'}
                      fontSize="9.8"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {node.version} · {node.ecosystem.length > 17 ? `${node.ecosystem.slice(0, 16)}…` : node.ecosystem}
                    </text>

                    {/* Path Step Index Badge when Use-Case Path is active */}
                    {stepIndex >= 0 && (
                      <g>
                        <circle
                          cx={left + nodeWidth - 14}
                          cy={top + 14}
                          r={9}
                          style={{ fill: 'var(--accent)' }}
                        />
                        <text
                          x={left + nodeWidth - 14}
                          y={top + 17.5}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="9.5"
                          fontWeight="700"
                        >
                          {stepIndex + 1}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Clean Footer Legend */}
          <div className="px-5 py-2.5 border-t border-slate-200/60 dark:border-white/10 bg-white/30 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                Language
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Framework / Runtime
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Protocol / Contract
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-violet-500" />
                Doc Toolchain
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono">
              <span>Solid: runtime / contract</span>
              <span>·</span>
              <span>Dashed: doc generation</span>
            </div>
          </div>
        </section>

        {/* Guide Inspector Panel */}
        <aside
          data-testid="stack-inspector"
          aria-label="Selected technology guide details"
          className="rounded-[28px] glass-surface p-5 space-y-5"
        >
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {CATEGORY_SINGULAR[selectedNode.category]} · {selectedNode.version} ·{' '}
              {linkedProject?.name ?? selectedNode.ecosystem}
            </p>
            <h2
              data-testid="stack-inspector-title"
              className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
            >
              {selectedNode.name}
            </h2>
            <p className="text-xs font-semibold text-[var(--accent)]">{selectedNode.role}</p>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 pt-1">
              {selectedNode.summary}
            </p>
          </div>

          <div className="rounded-2xl glass-inset p-3.5 space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              When to Use
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {selectedNode.whenToUse}
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Engineering Best Practices
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {selectedNode.bestPractices.map((tip) => (
                <li key={tip} className="flex items-start gap-2 leading-relaxed">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Starter Code Snippet */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Code2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                {selectedNode.starterTitle}
              </span>
              <button
                type="button"
                onClick={() => handleCopySnippet(selectedNode)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[var(--accent)] m3-interactive whitespace-nowrap"
              >
                {copiedSnippetId === selectedNode.id ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="p-3 rounded-2xl bg-slate-950 text-slate-100 text-[11px] leading-relaxed font-mono overflow-x-auto border border-slate-800">
              <code>{selectedNode.starterCode}</code>
            </pre>
          </div>

          {/* Connected Stack Neighbors */}
          <div className="space-y-2.5 pt-1 border-t border-slate-200/70 dark:border-white/10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Connected in Architecture
            </h3>
            <div className="space-y-2">
              {connectedContext.upstreamNodes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">From:</span>
                  {connectedContext.upstreamNodes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleSelectNode(n.id)}
                      className="px-2.5 py-1 rounded-full glass-inset text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[var(--accent)] m3-interactive whitespace-nowrap"
                    >
                      {n.shortLabel}
                    </button>
                  ))}
                </div>
              )}
              {connectedContext.downstreamNodes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">To:</span>
                  {connectedContext.downstreamNodes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleSelectNode(n.id)}
                      className="px-2.5 py-1 rounded-full glass-inset text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[var(--accent)] m3-interactive whitespace-nowrap"
                    >
                      {n.shortLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Primary Action */}
          <button
            type="button"
            data-testid="stack-open-docs-btn"
            onClick={() =>
              onNavigateDoc(selectedNode.linkedDocId, selectedNode.linkedProjectId)
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
          >
            Open Repository Docs ({linkedProject?.name ?? selectedNode.ecosystem})
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </aside>
      </div>

      {/* Reference Comparison Matrix */}
      <section
        aria-label="Language and framework reference comparison matrix"
        className="rounded-[28px] glass-surface overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Stack Reference Matrix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select any row to highlight its dependencies and starter code in the interactive diagram above.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="sr-only" htmlFor="stack-repo-filter">
              Filter by repository
            </label>
            <select
              id="stack-repo-filter"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium rounded-full glass-inset text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <option value="all">All Repositories</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {filteredNodes.length} {filteredNodes.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        </div>

        {filteredNodes.length === 0 ? (
          <div
            data-testid="stack-empty-state"
            className="px-6 py-10 text-center space-y-3"
          >
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No languages or frameworks match the current filters.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clear your search term or switch back to all stack layers to inspect the full DocAtlas matrix.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] m3-interactive"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3">Technology</th>
                  <th className="py-3 px-3">Layer</th>
                  <th className="py-3 px-3">Version</th>
                  <th className="py-3 px-3">Repository</th>
                  <th className="py-3 px-3">Cross-Ref Syntax</th>
                  <th className="py-3 pl-3 pr-5">Primary Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06] text-xs">
                {filteredNodes.map((node) => {
                  const isSelected = node.id === selectedNode.id;
                  const repo = projectMap.get(node.linkedProjectId);
                  return (
                    <tr
                      key={node.id}
                      onClick={() => handleSelectNode(node.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--accent-soft)]/55 dark:bg-[var(--accent-soft)]/25'
                          : 'hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 font-semibold text-slate-900 dark:text-slate-50 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectNode(node.id);
                          }}
                          className="inline-flex items-center gap-2 text-left focus:outline-none focus:underline"
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: CATEGORY_SWATCH[node.category].dot }}
                          />
                          {node.name}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {CATEGORY_SINGULAR[node.category]}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {node.version}
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {repo?.name ?? node.ecosystem}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {node.crossRefSyntax}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-slate-600 dark:text-slate-300">
                        {node.role}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
