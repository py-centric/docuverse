import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  GitCompareArrows,
  Layers,
  Users,
} from 'lucide-react';
import type {
  ProjectRepo,
  VisualChangelogChangeType,
  VisualChangelogEntry,
  VisualChangelogNode,
} from '../types/docs';

interface VisualChangelogPanelProps {
  entries: VisualChangelogEntry[];
  projects: ProjectRepo[];
  selectedEntryId: string;
  darkMode: boolean;
  onSelectEntry: (id: string) => void;
  onNavigateDoc: (projectId: string, version: string, docId?: string) => void;
}

type DiagramMode = 'architecture' | 'use-case';
type CompareState = 'diff' | 'before' | 'after';

const CHANGE_LABEL: Record<VisualChangelogChangeType, string> = {
  added: 'Added',
  changed: 'Changed',
  breaking: 'Breaking',
  deprecated: 'Deprecated',
  unchanged: 'Context',
};

function getChangeColors(
  change: VisualChangelogChangeType,
  darkMode: boolean
): { fill: string; stroke: string; badgeText: string; edgeStroke: string } {
  if (change === 'added') {
    return darkMode
      ? {
          fill: 'rgba(16, 185, 129, 0.16)',
          stroke: '#34d399',
          badgeText: '#6ee7b7',
          edgeStroke: '#34d399',
        }
      : {
          fill: 'rgba(16, 185, 129, 0.12)',
          stroke: '#059669',
          badgeText: '#047857',
          edgeStroke: '#059669',
        };
  }
  if (change === 'breaking') {
    return darkMode
      ? {
          fill: 'rgba(239, 68, 68, 0.18)',
          stroke: '#f87171',
          badgeText: '#fca5a5',
          edgeStroke: '#f87171',
        }
      : {
          fill: 'rgba(239, 68, 68, 0.11)',
          stroke: '#dc2626',
          badgeText: '#b91c1c',
          edgeStroke: '#dc2626',
        };
  }
  if (change === 'deprecated') {
    return darkMode
      ? {
          fill: 'rgba(245, 158, 11, 0.17)',
          stroke: '#fbbf24',
          badgeText: '#fde68a',
          edgeStroke: '#fbbf24',
        }
      : {
          fill: 'rgba(245, 158, 11, 0.12)',
          stroke: '#d97706',
          badgeText: '#b45309',
          edgeStroke: '#d97706',
        };
  }
  if (change === 'changed') {
    return darkMode
      ? {
          fill: 'rgba(122, 167, 255, 0.18)',
          stroke: '#7aa7ff',
          badgeText: '#9bc0ff',
          edgeStroke: '#7aa7ff',
        }
      : {
          fill: 'rgba(37, 87, 214, 0.11)',
          stroke: '#2557d6',
          badgeText: '#1d44b8',
          edgeStroke: '#2557d6',
        };
  }
  return darkMode
    ? {
        fill: 'rgba(30, 41, 59, 0.72)',
        stroke: 'rgba(148, 163, 184, 0.45)',
        badgeText: '#cbd5e1',
        edgeStroke: '#64748b',
      }
    : {
        fill: 'rgba(255, 255, 255, 0.88)',
        stroke: 'rgba(100, 116, 139, 0.45)',
        badgeText: '#475569',
        edgeStroke: '#94a3b8',
      };
}

export function VisualChangelogPanel({
  entries,
  projects,
  selectedEntryId,
  darkMode,
  onSelectEntry,
  onNavigateDoc,
}: VisualChangelogPanelProps) {
  const [diagramMode, setDiagramMode] = useState<DiagramMode>('architecture');
  const [compareState, setCompareState] = useState<CompareState>('diff');
  const [changeFilter, setChangeFilter] = useState<'all' | VisualChangelogChangeType>('all');

  const activeEntry =
    entries.find((e) => e.id === selectedEntryId) ?? entries[0];

  const nodes =
    diagramMode === 'architecture'
      ? activeEntry.architectureNodes
      : activeEntry.useCaseNodes;
  const edges =
    diagramMode === 'architecture'
      ? activeEntry.architectureEdges
      : activeEntry.useCaseEdges;

  const [selectedNodeId, setSelectedNodeId] = useState<string>(nodes[0]?.id ?? '');

  // Keep selected node synchronized when switching release or diagram mode
  useEffect(() => {
    const firstInteresting =
      nodes.find((n) => n.change !== 'unchanged') ?? nodes[0];
    setSelectedNodeId(firstInteresting?.id ?? '');
  }, [activeEntry.id, diagramMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedNode: VisualChangelogNode | undefined =
    nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );
  const activeProject = projectMap.get(activeEntry.projectId);

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.id, n])),
    [nodes]
  );

  const counts = useMemo(() => {
    const summary = { added: 0, changed: 0, breaking: 0, deprecated: 0 };
    for (const n of nodes) {
      if (n.change in summary) {
        summary[n.change as keyof typeof summary] += 1;
      }
    }
    return summary;
  }, [nodes]);

  const isNodeDimmed = (node: VisualChangelogNode) => {
    if (changeFilter !== 'all' && node.change !== changeFilter) return true;
    if (compareState === 'before' && node.change === 'added') return true;
    if (
      compareState === 'after' &&
      (node.change === 'breaking' || node.change === 'deprecated')
    ) {
      return true;
    }
    return false;
  };

  return (
    <section
      aria-label="Visual changelog diagrams"
      data-testid="visual-changelog-panel"
      className="rounded-[28px] glass-surface p-6 space-y-5"
    >
      {/* Header + Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent)]">
              <GitCompareArrows className="w-3.5 h-3.5" aria-hidden="true" />
              Visual Changelog
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {activeProject?.name} {activeEntry.previousVersion} → {activeEntry.version}
            </span>
          </div>
          <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-50">
            Interactive Architecture & Use-Case Evolution
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
            {activeEntry.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Diagram Type Toggle: Architecture vs Use-Case */}
          <div
            role="group"
            aria-label="Visual changelog diagram mode"
            className="inline-flex items-center p-1 rounded-full glass-inset"
          >
            <button
              type="button"
              data-testid="vc-mode-architecture"
              aria-pressed={diagramMode === 'architecture'}
              onClick={() => setDiagramMode('architecture')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                diagramMode === 'architecture'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Architecture
            </button>
            <button
              type="button"
              data-testid="vc-mode-usecase"
              aria-pressed={diagramMode === 'use-case'}
              onClick={() => setDiagramMode('use-case')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                diagramMode === 'use-case'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Use Cases
            </button>
          </div>

          {/* Release Switcher */}
          <label htmlFor="vc-release-select" className="sr-only">
            Select release visual diff
          </label>
          <select
            id="vc-release-select"
            data-testid="vc-release-select"
            value={activeEntry.id}
            onChange={(e) => onSelectEntry(e.target.value)}
            className="px-3.5 py-1.5 text-xs font-mono glass-inset rounded-full text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          >
            {entries.map((entry) => {
              const p = projectMap.get(entry.projectId);
              return (
                <option key={entry.id} value={entry.id}>
                  {p?.name ?? entry.projectId} {entry.previousVersion} → {entry.version}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Interactive Timeline Lens & Change Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div
          role="group"
          aria-label="Version comparison lens"
          className="inline-flex items-center p-1 rounded-full glass-inset"
        >
          {(
            [
              { id: 'diff', label: 'Delta Overlay' },
              { id: 'before', label: `Before (${activeEntry.previousVersion})` },
              { id: 'after', label: `After (${activeEntry.version})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={compareState === opt.id}
              onClick={() => setCompareState(opt.id)}
              className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                compareState === opt.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: 'all', label: `All (${nodes.length})` },
              { id: 'added', label: `Added (${counts.added})` },
              { id: 'changed', label: `Changed (${counts.changed})` },
              { id: 'breaking', label: `Breaking (${counts.breaking})` },
              { id: 'deprecated', label: `Deprecated (${counts.deprecated})` },
            ] as const
          ).map((filterOpt) => (
            <button
              key={filterOpt.id}
              type="button"
              aria-pressed={changeFilter === filterOpt.id}
              onClick={() => setChangeFilter(filterOpt.id)}
              className={`px-3 py-1 rounded-full font-medium m3-interactive whitespace-nowrap ${
                changeFilter === filterOpt.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] font-semibold'
                  : 'glass-inset text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {filterOpt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Interactive SVG Canvas + Selected Node Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-stretch">
        {/* Interactive SVG Canvas */}
        <div className="rounded-[22px] glass-inset p-3 overflow-x-auto flex items-center justify-center min-h-[320px]">
          <svg
            viewBox="0 0 840 340"
            className="w-full min-w-[640px] h-auto select-none"
            role="img"
            aria-label={`${activeProject?.name} ${activeEntry.version} ${diagramMode} visual changelog diagram`}
          >
            <defs>
              <marker
                id="vc-arrow-default"
                markerWidth="8"
                markerHeight="6"
                refX="7"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L8,3 L0,6 Z" fill={darkMode ? '#94a3b8' : '#64748b'} />
              </marker>
              <marker
                id="vc-arrow-added"
                markerWidth="8"
                markerHeight="6"
                refX="7"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L8,3 L0,6 Z" fill={darkMode ? '#34d399' : '#059669'} />
              </marker>
              <marker
                id="vc-arrow-breaking"
                markerWidth="8"
                markerHeight="6"
                refX="7"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L8,3 L0,6 Z" fill={darkMode ? '#f87171' : '#dc2626'} />
              </marker>
            </defs>

            {/* Edges */}
            {edges.map((edge) => {
              const fromNode = nodeMap.get(edge.from);
              const toNode = nodeMap.get(edge.to);
              if (!fromNode || !toNode) return null;

              const colors = getChangeColors(edge.change, darkMode);
              const dimmed =
                isNodeDimmed(fromNode) && isNodeDimmed(toNode);
              const dx = toNode.x - fromNode.x;
              const dy = toNode.y - fromNode.y;
              const getBoundaryOffset = (node: VisualChangelogNode, vx: number, vy: number) => {
                const halfW = node.role === 'actor' ? 68 : node.role === 'usecase' ? 100 : 94;
                const halfH = node.role === 'actor' ? 42 : node.role === 'usecase' ? 32 : 34;
                const scaleX = Math.abs(vx) > 0.001 ? halfW / Math.abs(vx) : Infinity;
                const scaleY = Math.abs(vy) > 0.001 ? halfH / Math.abs(vy) : Infinity;
                const t = Math.min(scaleX, scaleY);
                return { ox: vx * t, oy: vy * t };
              };
              const startOff = getBoundaryOffset(fromNode, dx, dy);
              const endOff = getBoundaryOffset(toNode, -dx, -dy);
              const x1 = fromNode.x + startOff.ox;
              const y1 = fromNode.y + startOff.oy;
              const x2 = toNode.x + endOff.ox;
              const y2 = toNode.y + endOff.oy;

              const midX = (x1 + x2) / 2;
              const midY = (y1 + y2) / 2;
              const labelWidth = Math.max(88, edge.label.length * 6.2 + 16);

              const markerId =
                edge.change === 'added'
                  ? 'url(#vc-arrow-added)'
                  : edge.change === 'breaking'
                  ? 'url(#vc-arrow-breaking)'
                  : 'url(#vc-arrow-default)';

              return (
                <g key={edge.id} opacity={dimmed ? 0.22 : 0.94}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={colors.edgeStroke}
                    strokeWidth={edge.change === 'added' || edge.change === 'changed' ? 2.2 : 1.7}
                    strokeDasharray={edge.dashed ? '5 4' : undefined}
                    markerEnd={markerId}
                  />
                  <rect
                    x={midX - labelWidth / 2}
                    y={midY - 9}
                    width={labelWidth}
                    height={18}
                    rx={9}
                    fill={darkMode ? 'rgba(11, 17, 32, 0.94)' : 'rgba(255, 255, 255, 0.96)'}
                    stroke={darkMode ? 'rgba(148, 163, 184, 0.18)' : 'rgba(148, 163, 184, 0.25)'}
                    strokeWidth={0.8}
                  />
                  <text
                    x={midX}
                    y={midY + 3}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill={colors.badgeText}
                  >
                    {edge.label}
                  </text>
                </g>
              );
            })}

            {/* Nodes */}
            {nodes.map((node) => {
              const colors = getChangeColors(node.change, darkMode);
              const isSelected = selectedNode?.id === node.id;
              const dimmed = isNodeDimmed(node);

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  data-testid={`vc-node-${node.id}`}
                  aria-label={`${node.label} (${CHANGE_LABEL[node.change]})`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedNodeId(node.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedNodeId(node.id);
                    }
                  }}
                  opacity={dimmed ? 0.28 : 1}
                  className="cursor-pointer focus:outline-none"
                >
                  {node.role === 'usecase' ? (
                    <ellipse
                      cx={node.x}
                      cy={node.y}
                      rx={100}
                      ry={32}
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth={isSelected ? 3 : 1.8}
                      strokeDasharray={
                        node.change === 'breaking' || node.change === 'deprecated'
                          ? '5 3'
                          : undefined
                      }
                    />
                  ) : node.role === 'actor' ? (
                    <rect
                      x={node.x - 68}
                      y={node.y - 42}
                      width={136}
                      height={84}
                      rx={22}
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth={isSelected ? 3 : 1.8}
                    />
                  ) : (
                    <rect
                      x={node.x - 94}
                      y={node.y - 34}
                      width={188}
                      height={68}
                      rx={18}
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth={isSelected ? 3 : 1.8}
                      strokeDasharray={
                        node.change === 'breaking' || node.change === 'deprecated'
                          ? '5 3'
                          : undefined
                      }
                    />
                  )}

                  {/* Change status tag above top of node */}
                  <text
                    x={node.x}
                    y={node.y - 16}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    letterSpacing="0.04em"
                    fill={colors.badgeText}
                  >
                    {CHANGE_LABEL[node.change].toUpperCase()}
                  </text>

                  {/* Node Title */}
                  <text
                    x={node.x}
                    y={node.y + 3}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill={darkMode ? '#f8fafc' : '#0f172a'}
                  >
                    {node.label}
                  </text>

                  {/* Subtitle */}
                  <text
                    x={node.x}
                    y={node.y + 19}
                    textAnchor="middle"
                    fontSize="10"
                    fill={darkMode ? '#cbd5e1' : '#475569'}
                  >
                    {node.subtitle}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Before / After Inspector */}
        {selectedNode && (
          <aside
            aria-label="Selected visual changelog node details"
            data-testid="vc-node-inspector"
            className="rounded-[22px] glass-inset p-4 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div>
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                  {CHANGE_LABEL[selectedNode.change]} · {selectedNode.role}
                </span>
                <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-50">
                  {selectedNode.label}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedNode.subtitle}
                </p>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10 text-xs">
                <div>
                  <span className="block font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Before ({activeEntry.previousVersion})
                  </span>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                    {selectedNode.beforeNote}
                  </p>
                </div>

                <div>
                  <span className="block font-mono text-[11px] font-semibold text-[var(--accent)]">
                    After ({activeEntry.version})
                  </span>
                  <p className="mt-0.5 text-slate-800 dark:text-slate-200 leading-relaxed">
                    {selectedNode.afterNote}
                  </p>
                </div>
              </div>
            </div>

            {selectedNode.docId && (
              <button
                type="button"
                onClick={() =>
                  onNavigateDoc(
                    activeEntry.projectId,
                    activeEntry.version,
                    selectedNode.docId
                  )
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] m3-interactive whitespace-nowrap"
              >
                Open module documentation
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </aside>
        )}
      </div>
    </section>
  );
}
