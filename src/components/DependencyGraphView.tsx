import { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { DependencyEdge, DependencyNode, ProjectRepo } from '../types/docs';
import { analyzeDependencyNode } from '../utils/docUtils';

interface DependencyGraphViewProps {
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  projects: ProjectRepo[];
  onNavigateDoc: (docId: string, projectId: string) => void;
}

const LAYER_LABELS: Record<DependencyNode['layer'], string> = {
  client: 'Client SDKs',
  gateway: 'Edge Gateway',
  core: 'Control Plane',
  runtime: 'Execution Runtime',
};

export function DependencyGraphView({
  nodes,
  edges,
  projects,
  onNavigateDoc,
}: DependencyGraphViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>(nodes[4]?.id ?? nodes[0]?.id ?? '');
  const [edgeKindFilter, setEdgeKindFilter] = useState<'all' | DependencyEdge['kind']>('all');

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const visibleEdges = useMemo(
    () => edges.filter((e) => edgeKindFilter === 'all' || e.kind === edgeKindFilter),
    [edges, edgeKindFilter]
  );

  const analysis = useMemo(
    () => analyzeDependencyNode(selectedNodeId, nodes, visibleEdges),
    [selectedNodeId, nodes, visibleEdges]
  );

  const selectedNode = nodeMap.get(selectedNodeId) ?? nodes[0];
  const highlightedIds = new Set<string>([
    selectedNodeId,
    ...analysis.directDependencies.map((n) => n.id),
    ...analysis.directDependents.map((n) => n.id),
    ...analysis.transitiveImpact.map((n) => n.id),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Cross-Repository Dependency Graph
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect module dependencies, version constraints, intersphinx bindings, and upstream blast radius across all integrated repositories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            {analysis.hasCycle ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                Cycle detected
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Acyclic DAG verified
              </>
            )}
          </span>

          <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['all', 'runtime', 'protocol', 'intersphinx', 'ffi'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setEdgeKindFilter(kind)}
                className={`px-3 py-1 text-xs font-semibold rounded-full capitalize m3-interactive whitespace-nowrap ${
                  edgeKindFilter === kind
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {kind}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">
        {/* Interactive SVG Graph Canvas */}
        <div className="rounded-[28px] glass-surface overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-white/[0.03] flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Select any module node to trace dependencies and impact radius</span>
            <span className="font-mono tabular-nums">
              {nodes.length} modules · {visibleEdges.length} edges
            </span>
          </div>

          <div className="overflow-x-auto p-4">
            <svg
              viewBox="0 0 1060 360"
              className="w-full h-auto"
              role="img"
              aria-label="Interactive cross-repository dependency graph"
              data-testid="dependency-graph-svg"
            >
              <defs>
                <marker
                  id="dep-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" className="fill-slate-400 dark:fill-slate-500" />
                </marker>
                <marker
                  id="dep-arrow-active"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" style={{ fill: 'var(--accent)' }} />
                </marker>
              </defs>

              {/* Layer Column Headers */}
              {[
                { label: LAYER_LABELS.client, x: 115 },
                { label: LAYER_LABELS.gateway, x: 375 },
                { label: LAYER_LABELS.core, x: 645 },
                { label: LAYER_LABELS.runtime, x: 925 },
              ].map((col) => (
                <g key={col.label}>
                  <text
                    x={col.x}
                    y={24}
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-500 text-[11px] font-medium"
                  >
                    {col.label}
                  </text>
                  <line
                    x1={col.x}
                    y1={36}
                    x2={col.x}
                    y2={335}
                    strokeDasharray="3 4"
                    className="stroke-slate-200 dark:stroke-slate-800"
                  />
                </g>
              ))}

              {/* Edges */}
              {visibleEdges.map((edge) => {
                const from = nodeMap.get(edge.from);
                const to = nodeMap.get(edge.to);
                if (!from || !to) return null;

                const isIncident =
                  edge.from === selectedNodeId || edge.to === selectedNodeId;
                const isVertical = from.x === to.x;
                const isLongJump = Math.abs(to.x - from.x) > 350;

                let pathD: string;
                let labelX: number;
                let labelY: number;
                let labelAnchor: 'middle' | 'start' = 'middle';

                if (isVertical) {
                  const x1 = from.x;
                  const y1 = from.y + 30;
                  const x2 = to.x;
                  const y2 = to.y - 34;
                  pathD = `M ${x1} ${y1} L ${x2} ${y2}`;
                  labelX = x1 + 10;
                  labelY = (y1 + y2) / 2 + 4;
                  labelAnchor = 'start';
                } else if (isLongJump) {
                  // Route cleanly above intermediate layer nodes
                  const x1 = from.x + 20;
                  const y1 = from.y - 30;
                  const x2 = to.x - 20;
                  const y2 = to.y - 32;
                  const peakY = 44;
                  pathD = `M ${x1} ${y1} C ${x1 + 40} ${peakY}, ${x2 - 40} ${peakY}, ${x2} ${y2}`;
                  labelX = (x1 + x2) / 2;
                  labelY = peakY + 12;
                } else {
                  const x1 = from.x + 90;
                  const y1 = from.y;
                  const x2 = to.x - 94;
                  const y2 = to.y;
                  const midX = (x1 + x2) / 2;
                  pathD = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
                  labelX = midX;
                  labelY = (y1 + y2) / 2 - 8;
                }

                const labelW = Math.max(46, edge.constraint.length * 6.4 + 10);

                return (
                  <g key={`${edge.from}-${edge.to}`}>
                    <path
                      d={pathD}
                      fill="none"
                      strokeWidth={isIncident ? 2.2 : 1.4}
                      strokeDasharray={edge.kind === 'intersphinx' ? '5 3' : undefined}
                      markerEnd={isIncident ? 'url(#dep-arrow-active)' : 'url(#dep-arrow)'}
                      style={isIncident ? { stroke: 'var(--accent)' } : undefined}
                      className={isIncident ? '' : 'stroke-slate-300 dark:stroke-slate-700'}
                    />
                    <rect
                      x={labelAnchor === 'middle' ? labelX - labelW / 2 : labelX - 4}
                      y={labelY - 10}
                      width={labelW}
                      height={14}
                      rx={3}
                      className="fill-white dark:fill-[#0f172a]"
                    />
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor={labelAnchor}
                      className="fill-slate-600 dark:fill-slate-400 text-[10px] font-mono"
                    >
                      {edge.constraint}
                    </text>
                  </g>
                );
              })}

              {/* Interactive Nodes */}
              {nodes.map((node) => {
                const isSelected = node.id === selectedNodeId;
                const isRelated = highlightedIds.has(node.id);
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x - 90}, ${node.y - 29})`}
                    role="button"
                    tabIndex={0}
                    aria-label={`Select module ${node.label} ${node.version}`}
                    onClick={() => setSelectedNodeId(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedNodeId(node.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                    style={{ opacity: isRelated ? 1 : 0.45 }}
                  >
                    <rect
                      width="180"
                      height="58"
                      rx="8"
                      strokeWidth={isSelected ? 2 : 1}
                      style={
                        isSelected
                          ? { stroke: 'var(--accent)', fill: 'var(--accent-soft)' }
                          : undefined
                      }
                      className={
                        isSelected
                          ? ''
                          : 'fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700'
                      }
                    />
                    <text
                      x="12"
                      y="24"
                      className="fill-slate-900 dark:fill-slate-100 text-[11.5px] font-mono font-semibold"
                    >
                      {node.label.length > 23 ? `${node.label.slice(0, 22)}…` : node.label}
                    </text>
                    <text
                      x="12"
                      y="42"
                      className="fill-slate-500 dark:fill-slate-400 text-[10.5px] font-mono"
                    >
                      {node.engine} · {node.version} · {node.status}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Selected Node Impact Inspector */}
        {selectedNode && (
          <aside className="rounded-[28px] glass-surface p-5 space-y-5">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {projectMap.get(selectedNode.projectId)?.name} · {selectedNode.engine} ·{' '}
                <span className="font-mono">{selectedNode.version}</span>
              </p>
              <h2 className="mt-1 text-base font-bold font-mono text-slate-900 dark:text-slate-100 break-all">
                {selectedNode.label}
              </h2>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {selectedNode.description}
              </p>
              <button
                type="button"
                onClick={() => onNavigateDoc(selectedNode.docId, selectedNode.projectId)}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Open module documentation
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Direct Dependencies ({analysis.directDependencies.length})
              </h3>
              {analysis.directDependencies.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Leaf runtime module with zero outbound dependencies.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {analysis.directDependencies.map((dep) => (
                    <li key={dep.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(dep.id)}
                        className="text-xs font-mono text-slate-700 dark:text-slate-300 hover:text-[var(--accent)]"
                      >
                        {dep.label} ({dep.version})
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Upstream Impact Radius ({analysis.transitiveImpact.length})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Modules whose docs or contracts require re-validation when {selectedNode.label} changes:
              </p>
              {analysis.transitiveImpact.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No upstream consumers depend on this node.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {analysis.transitiveImpact.map((imp) => (
                    <li key={imp.id} className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(imp.id)}
                        className="font-mono text-slate-700 dark:text-slate-300 hover:text-[var(--accent)]"
                      >
                        {imp.label}
                      </button>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {imp.version}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
