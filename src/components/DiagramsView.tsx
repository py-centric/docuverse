import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Code2,
  Download,
  FileCode2,
  FileImage,
  FileText,
  FolderGit2,
  GitBranch,
  Layers,
  Network,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Search,
  StickyNote,
  Tag,
  Workflow,
  X,
} from 'lucide-react';
import type { AccentTheme, DiagramItem, DocPage, ProjectRepo } from '../types/docs';
import { matchDiagramNodeToDoc, parseMermaidThumbnailPreview } from '../utils/docUtils';
import {
  detectDiagramProtocols,
  extractDiagramProjects,
  extractDiagramProtocols,
  extractDiagramTags,
  extractDiagramTiers,
  filterAndSortDiagrams,
  getDiagramTierLabel,
  togglePinnedDiagram,
} from '../utils/diagramLibraryUtils';
import {
  exportSvgElement,
  type DiagramExportFormat,
  type FormattedDiagramPdfOptions,
} from '../utils/diagramExport';
import { MermaidRenderer } from './MermaidRenderer';
import { DiagramMarkdownBadgePanel } from './DiagramMarkdownBadgePanel';
import {
  BlueprintCanvasViewport,
  type BlueprintFocusRequest,
  type BlueprintMinimapSpec,
} from './BlueprintCanvasViewport';
import {
  DiagramNodeNotesPanel,
  SimpleMarkdownView,
} from './DiagramNodeNotesPanel';
import { DiagramTimelinePlayer } from './DiagramTimelinePlayer';
import {
  BookmarkCollectionPicker,
  type BookmarkControllerProps,
} from './BookmarkControls';
import {
  DiagramLayerBreadcrumbs,
  type BreadcrumbLeafOption,
} from './DiagramLayerBreadcrumbs';
import {
  buildLayerSummaries,
  detectDiagramRelatedLayers,
  getArchitectureLayerMeta,
  getDiagramsForLayer,
  inferDiagramPrimaryLayer,
  resolveRelatedLayers,
  resolveTargetDiagramForScope,
  type ArchitectureLayerId,
  type BreadcrumbScopeId,
} from '../utils/diagramLayerBreadcrumbs';
import {
  STICKY_NOTE_COLOR_META,
  deleteDiagramNodeNote,
  getAnnotatedNodeKeysForDiagram,
  getNotesForDiagram,
  getNotesForNode,
  loadDiagramNodeNotes,
  saveDiagramNodeNotes,
  togglePinNodeNote,
  upsertDiagramNodeNote,
  type DiagramNodeNote,
  type UpsertDiagramNodeNoteInput,
} from '../utils/diagramNodeNotes';
import {
  ARCHITECTURE_TIMELINE_STEPS,
  TOTAL_TIMELINE_STEPS,
  computeEdgeTimelineState,
  computeNodeTimelineState,
  getNextTimelineStep,
  getPlaybackIntervalMs,
  getPreviousTimelineStep,
  getPrimaryFocusNodeForStep,
  type PlaybackSpeed,
} from '../utils/diagramTimeline';

const PINNED_DIAGRAMS_STORAGE_KEY = 'docatlas_pinned_diagrams_v1';

function loadPinnedDiagramIds(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_DIAGRAMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function MermaidDiagramThumbnail({
  code,
  diagramId,
  title,
  isSelected,
}: {
  code: string;
  diagramId: string;
  title: string;
  isSelected: boolean;
}) {
  const preview = useMemo(() => parseMermaidThumbnailPreview(code), [code]);
  const nodeMap = useMemo(
    () => new Map(preview.nodes.map((n) => [n.id, n])),
    [preview.nodes]
  );

  return (
    <div
      data-testid={`diagram-thumbnail-${diagramId}`}
      className={`w-[118px] h-[68px] shrink-0 rounded-2xl overflow-hidden border flex items-center justify-center p-1.5 ${
        isSelected
          ? 'border-[var(--accent-border)] bg-white/90 dark:bg-slate-900/90 shadow-xs'
          : 'border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-900/60'
      }`}
    >
      <svg
        viewBox="0 0 140 64"
        className="w-full h-full"
        role="img"
        aria-label={`Thumbnail preview for ${title}`}
      >
        <defs>
          <marker
            id={`thumb-arrow-${diagramId}`}
            viewBox="0 0 8 8"
            refX="6"
            refY="4"
            markerWidth="4"
            markerHeight="4"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 8 4 L 0 7 z" style={{ fill: 'var(--accent)' }} />
          </marker>
        </defs>

        {preview.diagramType === 'sequence' ? (
          <>
            {/* Sequence Participant Lifelines */}
            {preview.nodes.map((node) => (
              <g key={node.id}>
                <line
                  x1={node.x}
                  y1={20}
                  x2={node.x}
                  y2={58}
                  strokeDasharray="2 2"
                  className="stroke-slate-300 dark:stroke-slate-700"
                  strokeWidth="1"
                />
                <rect
                  x={node.x - 14}
                  y={6}
                  width={28}
                  height={13}
                  rx={3}
                  style={{ stroke: 'var(--accent)', fill: 'var(--accent-soft)' }}
                  strokeWidth="1"
                />
                <text
                  x={node.x}
                  y={14.5}
                  textAnchor="middle"
                  className="fill-slate-800 dark:fill-slate-100 text-[6px] font-mono font-semibold"
                >
                  {node.label.slice(0, 6)}
                </text>
              </g>
            ))}
            {/* Sequence Message Arrows */}
            {preview.edges.slice(0, 3).map((edge, idx) => {
              const fromNode = nodeMap.get(edge.from);
              const toNode = nodeMap.get(edge.to);
              if (!fromNode || !toNode) return null;
              const y = 27 + idx * 11;
              return (
                <line
                  key={`${edge.from}-${edge.to}-${idx}`}
                  x1={fromNode.x}
                  y1={y}
                  x2={toNode.x}
                  y2={y}
                  strokeDasharray={edge.dashed ? '2.5 2' : undefined}
                  style={{ stroke: 'var(--accent)' }}
                  strokeWidth="1.2"
                  markerEnd={`url(#thumb-arrow-${diagramId})`}
                />
              );
            })}
          </>
        ) : (
          <>
            {/* Flowchart Edges */}
            {preview.edges.map((edge, idx) => {
              const fromNode = nodeMap.get(edge.from);
              const toNode = nodeMap.get(edge.to);
              if (!fromNode || !toNode) return null;
              return (
                <line
                  key={`${edge.from}-${edge.to}-${idx}`}
                  x1={fromNode.x}
                  y1={fromNode.y}
                  x2={toNode.x}
                  y2={toNode.y}
                  strokeDasharray={edge.dashed ? '3 2' : undefined}
                  style={{ stroke: 'var(--accent)' }}
                  strokeWidth="1.25"
                  markerEnd={`url(#thumb-arrow-${diagramId})`}
                />
              );
            })}
            {/* Flowchart Nodes */}
            {preview.nodes.map((node) => (
              <g key={node.id} transform={`translate(${node.x - 17}, ${node.y - 8})`}>
                <rect
                  width="34"
                  height="16"
                  rx="4"
                  style={{ stroke: 'var(--accent)' }}
                  className="fill-white dark:fill-slate-900"
                  strokeWidth="1.2"
                />
                <text
                  x="17"
                  y="10.5"
                  textAnchor="middle"
                  className="fill-slate-800 dark:fill-slate-100 text-[6.2px] font-mono font-semibold"
                >
                  {node.label.slice(0, 7)}
                </text>
              </g>
            ))}
          </>
        )}
      </svg>
    </div>
  );
}

interface DiagramsViewProps {
  diagrams: DiagramItem[];
  projects: ProjectRepo[];
  docPages: DocPage[];
  selectedDiagramId: string;
  darkMode: boolean;
  accent: AccentTheme;
  bookmarkController: BookmarkControllerProps;
  onSelectDiagram: (id: string) => void;
  onUpdateDiagramCode: (id: string, nextCode: string) => void;
  onNavigateDoc: (docId: string, projectId: string) => void;
}

interface BlueprintNode {
  id: string;
  label: string;
  subtitle: string;
  layer: 'client' | 'edge' | 'control' | 'runtime';
  x: number;
  y: number;
  docId: string;
  projectId: string;
  protocol: string;
  details: string;
}

interface BlueprintEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  stepIndex: number;
  dashed?: boolean;
}

const BLUEPRINT_NODES: BlueprintNode[] = [
  {
    id: 'bp-pypulse',
    label: 'PyPulse SDK',
    subtitle: 'Sphinx · v3.2.0',
    layer: 'client',
    x: 104,
    y: 165,
    docId: 'pypulse-telemetry-client',
    projectId: 'pypulse-sdk',
    protocol: 'HTTP/2 + gRPC',
    details: 'Batches HDR latency histograms via async TelemetryClient with backpressure jitter.',
  },
  {
    id: 'bp-nexus',
    label: 'Nexus Gateway',
    subtitle: 'OpenAPI 3.1 · v1.2.0',
    layer: 'edge',
    x: 388,
    y: 165,
    docId: 'nexus-edge-contract',
    projectId: 'nexus-gateway',
    protocol: 'Ed25519 JWT',
    details: 'Validates scoped bearer tokens, terminates TLS, and applies signed EWMA route weights.',
  },
  {
    id: 'bp-aether',
    label: 'Aether Core',
    subtitle: 'Zensical · v1.2.0',
    layer: 'control',
    x: 680,
    y: 82,
    docId: 'aether-mesh-routing',
    projectId: 'aether-core',
    protocol: 'EWMA Ring Sync',
    details: 'Evaluates failover_budget (max 1.5% error ratio) and broadcasts atomic route revisions.',
  },
  {
    id: 'bp-indexer',
    label: 'Pipeline & Indexer',
    subtitle: 'Zensical · v1.2.0',
    layer: 'control',
    x: 680,
    y: 248,
    docId: 'aether-pipelines',
    projectId: 'aether-core',
    protocol: 'Canary Gate',
    details: 'Verifies cross-references across Sphinx, Zensical, and Cargo docs with 3s atomic rollback.',
  },
  {
    id: 'bp-ring',
    label: 'Helios RingBuffer',
    subtitle: 'Cargo Docs · v1.4.0',
    layer: 'runtime',
    x: 972,
    y: 82,
    docId: 'helios-ringbuffer',
    projectId: 'helios-runtime',
    protocol: 'Lock-Free FFI',
    details: '64-byte cache-aligned SPSC/MPSC queue handing zero-copy slices to worker threads.',
  },
  {
    id: 'bp-wal',
    label: 'WAL SegmentWriter',
    subtitle: 'Cargo Docs · v1.4.0',
    layer: 'runtime',
    x: 972,
    y: 248,
    docId: 'helios-wal-storage',
    projectId: 'helios-runtime',
    protocol: 'io_uring Direct I/O',
    details: 'Flushes 4KB-aligned CRC32C WAL segments returning monotonic durable LSN commits.',
  },
];

const BLUEPRINT_EDGES: BlueprintEdge[] = [
  { id: 'e1', from: 'bp-pypulse', to: 'bp-nexus', label: '1. Telemetry', stepIndex: 1 },
  { id: 'e2', from: 'bp-nexus', to: 'bp-aether', label: '2. EWMA Delta', stepIndex: 2 },
  { id: 'e3', from: 'bp-aether', to: 'bp-ring', label: '3. Zero-Copy', stepIndex: 3 },
  { id: 'e4', from: 'bp-ring', to: 'bp-wal', label: '4. Durable LSN', stepIndex: 4 },
  { id: 'e5', from: 'bp-aether', to: 'bp-indexer', label: 'Cross-Ref Sync', stepIndex: 2, dashed: true },
  { id: 'e6', from: 'bp-nexus', to: 'bp-indexer', label: 'Canary Probe', stepIndex: 4, dashed: true },
];

export function DiagramsView({
  diagrams,
  projects,
  docPages,
  selectedDiagramId,
  darkMode,
  accent,
  bookmarkController,
  onSelectDiagram,
  onUpdateDiagramCode,
  onNavigateDoc,
}: DiagramsViewProps) {
  const [surfaceMode, setSurfaceMode] = useState<'mermaid' | 'canvas'>('mermaid');
  const [kindFilter, setKindFilter] = useState<'all' | 'architecture' | 'sequence' | 'dataflow'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | ArchitectureLayerId>('all');
  const [projectFilter, setProjectFilter] = useState<'all' | string>('all');
  const [protocolFilter, setProtocolFilter] = useState<'all' | string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>(loadPinnedDiagramIds);
  const [pinnedOnly, setPinnedOnly] = useState<boolean>(false);
  const [showEditor, setShowEditor] = useState(true);
  const [clickedMermaidNode, setClickedMermaidNode] = useState<{
    label: string;
    matchedDoc: DocPage | null;
  } | null>(null);

  // Interactive Blueprint Canvas state
  const [selectedBpNodeId, setSelectedBpNodeId] = useState<string>('bp-aether');
  const [bpFocusRequest, setBpFocusRequest] = useState<BlueprintFocusRequest | null>(null);
  const [canvasScope, setCanvasScope] = useState<BreadcrumbScopeId>('system');
  const [visibleLayers, setVisibleLayers] = useState<Record<BlueprintNode['layer'], boolean>>({
    client: true,
    edge: true,
    control: true,
    runtime: true,
  });
  const [traceStep, setTraceStep] = useState<number>(0);
  const [isPlayingTimeline, setIsPlayingTimeline] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>('1x');
  const [loopTimeline, setLoopTimeline] = useState<boolean>(true);

  // Node Sticky Notes state (shared across Interactive Canvas & Mermaid Studio)
  const [nodeNotes, setNodeNotes] = useState<DiagramNodeNote[]>(() => loadDiagramNodeNotes());
  const [showCanvasStickyNotes, setShowCanvasStickyNotes] = useState<boolean>(true);

  // Diagram Export dropdown state & refs
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<DiagramExportFormat | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const mermaidViewportRef = useRef<HTMLDivElement | null>(null);
  const canvasSvgRef = useRef<SVGSVGElement | null>(null);

  const [initialSnapshots] = useState<Record<string, string>>(() =>
    Object.fromEntries(diagrams.map((d) => [d.id, d.mermaidCode]))
  );

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_DIAGRAMS_STORAGE_KEY, JSON.stringify(pinnedIds));
    } catch {
      // Ignore storage write errors in restricted iframe environments
    }
  }, [pinnedIds]);

  useEffect(() => {
    saveDiagramNodeNotes(nodeNotes);
  }, [nodeNotes]);

  useEffect(() => {
    if (surfaceMode !== 'canvas') {
      setIsPlayingTimeline(false);
    }
  }, [surfaceMode]);

  useEffect(() => {
    if (surfaceMode !== 'canvas' || !isPlayingTimeline) return;
    const intervalMs = getPlaybackIntervalMs(playbackSpeed);
    const timerId = window.setInterval(() => {
      setTraceStep((prev) => {
        const result = getNextTimelineStep(prev, TOTAL_TIMELINE_STEPS, loopTimeline);
        if (!result.keepPlaying) {
          setIsPlayingTimeline(false);
        }
        return result.nextStep;
      });
    }, intervalMs);
    return () => window.clearInterval(timerId);
  }, [surfaceMode, isPlayingTimeline, playbackSpeed, loopTimeline]);

  useEffect(() => {
    if (surfaceMode !== 'canvas' || traceStep <= 0) return;
    const focusNodeId = getPrimaryFocusNodeForStep(traceStep);
    if (focusNodeId && BLUEPRINT_NODES.some((n) => n.id === focusNodeId)) {
      setSelectedBpNodeId(focusNodeId);
    }
  }, [surfaceMode, traceStep]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenuOpen]);

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const docMap = new Map(docPages.map((d) => [d.id, d]));

  const availableTags = useMemo(() => extractDiagramTags(diagrams), [diagrams]);
  const availableTiers = useMemo(() => extractDiagramTiers(diagrams), [diagrams]);
  const availableProjects = useMemo(
    () => extractDiagramProjects(diagrams, projects),
    [diagrams, projects]
  );
  const availableProtocols = useMemo(() => extractDiagramProtocols(diagrams), [diagrams]);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const filtered = useMemo(
    () =>
      filterAndSortDiagrams(diagrams, {
        kind: kindFilter,
        tier: tierFilter,
        projectId: projectFilter,
        protocol: protocolFilter,
        query: searchQuery,
        selectedTags,
        pinnedIds,
        pinnedOnly,
      }),
    [
      diagrams,
      kindFilter,
      tierFilter,
      projectFilter,
      protocolFilter,
      searchQuery,
      selectedTags,
      pinnedIds,
      pinnedOnly,
    ]
  );

  const active = filtered.find((d) => d.id === selectedDiagramId) ?? filtered[0] ?? null;

  const hasActiveFilters =
    kindFilter !== 'all' ||
    tierFilter !== 'all' ||
    projectFilter !== 'all' ||
    protocolFilter !== 'all' ||
    searchQuery.trim().length > 0 ||
    selectedTags.length > 0 ||
    pinnedOnly;

  const handleTogglePin = (diagramId: string) => {
    setPinnedIds((prev) => togglePinnedDiagram(prev, diagramId));
  };

  const handleToggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleResetLibraryFilters = () => {
    setKindFilter('all');
    setTierFilter('all');
    setProjectFilter('all');
    setProtocolFilter('all');
    setSearchQuery('');
    setSelectedTags([]);
    setPinnedOnly(false);
  };

  const focusBpNode = (node: BlueprintNode) => {
    setSelectedBpNodeId(node.id);
    setCanvasScope(node.layer);
    setBpFocusRequest((prev) => ({
      nodeId: node.id,
      svgPoint: { x: node.x, y: node.y },
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  const handleMermaidNodeClick = (label: string) => {
    const matchedDoc = matchDiagramNodeToDoc(label, docPages);
    setClickedMermaidNode({ label, matchedDoc });
  };

  const handleSaveNodeNote = (input: UpsertDiagramNodeNoteInput) => {
    setNodeNotes((prev) => upsertDiagramNodeNote(prev, input));
  };

  const handleDeleteNodeNote = (noteId: string) => {
    setNodeNotes((prev) => deleteDiagramNodeNote(prev, noteId));
  };

  const handleTogglePinNodeNote = (noteId: string) => {
    setNodeNotes((prev) => togglePinNodeNote(prev, noteId));
  };

  const visibleBpNodes = useMemo(
    () => BLUEPRINT_NODES.filter((n) => visibleLayers[n.layer]),
    [visibleLayers]
  );
  const visibleBpNodeMap = useMemo(
    () => new Map(visibleBpNodes.map((n) => [n.id, n])),
    [visibleBpNodes]
  );
  const visibleBpEdges = useMemo(
    () => BLUEPRINT_EDGES.filter((e) => visibleBpNodeMap.has(e.from) && visibleBpNodeMap.has(e.to)),
    [visibleBpNodeMap]
  );
  const selectedBpNode =
    visibleBpNodeMap.get(selectedBpNodeId) ?? visibleBpNodes[0] ?? BLUEPRINT_NODES[0];

  const canvasDiagramNotes = useMemo(
    () => getNotesForDiagram(nodeNotes, 'canvas', 'interactive-architecture-blueprint'),
    [nodeNotes]
  );
  const canvasAnnotatedNodeKeys = useMemo(
    () => getAnnotatedNodeKeysForDiagram(nodeNotes, 'canvas', 'interactive-architecture-blueprint'),
    [nodeNotes]
  );
  const selectedBpNodeNotes = useMemo(
    () =>
      selectedBpNode
        ? getNotesForNode(
            nodeNotes,
            'canvas',
            'interactive-architecture-blueprint',
            selectedBpNode.id
          )
        : [],
    [nodeNotes, selectedBpNode]
  );

  const mermaidDiagramNotes = useMemo(
    () => (active ? getNotesForDiagram(nodeNotes, 'mermaid', active.id) : []),
    [nodeNotes, active]
  );
  const mermaidAnnotatedNodeKeys = useMemo(
    () =>
      active
        ? getAnnotatedNodeKeysForDiagram(nodeNotes, 'mermaid', active.id)
        : new Set<string>(),
    [nodeNotes, active]
  );
  const selectedMermaidNodeNotes = useMemo(
    () =>
      active && clickedMermaidNode
        ? getNotesForNode(nodeNotes, 'mermaid', active.id, clickedMermaidNode.label)
        : [],
    [nodeNotes, active, clickedMermaidNode]
  );

  const canvasMinimapSpec: BlueprintMinimapSpec = useMemo(
    () => ({
      viewBox: { x: 0, y: -74, width: 1080, height: 478 },
      nodes: visibleBpNodes.map((node) => ({
        id: node.id,
        x: node.x - 84,
        y: node.y - 29,
        width: 168,
        height: 58,
        label: node.label,
        selected: node.id === selectedBpNode?.id,
        highlighted: computeNodeTimelineState(node.id, traceStep) === 'active',
        hasNote: canvasAnnotatedNodeKeys.has(node.id),
      })),
      edges: visibleBpEdges
        .map((edge) => {
          const from = visibleBpNodeMap.get(edge.from);
          const to = visibleBpNodeMap.get(edge.to);
          if (!from || !to) return null;
          return {
            x1: from.x,
            y1: from.y,
            x2: to.x,
            y2: to.y,
            highlighted:
              computeEdgeTimelineState(edge.stepIndex, traceStep) === 'active' ||
              (traceStep === 0 &&
                (edge.from === selectedBpNode?.id || edge.to === selectedBpNode?.id)),
          };
        })
        .filter((e): e is NonNullable<typeof e> => e !== null),
    }),
    [visibleBpNodes, visibleBpEdges, visibleBpNodeMap, selectedBpNode, traceStep, canvasAnnotatedNodeKeys]
  );

  const toggleLayer = (layer: BlueprintNode['layer']) => {
    setVisibleLayers((prev) => {
      const next = { ...prev, [layer]: !prev[layer] };
      // Prevent turning off all 4 layers at once
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  };

  // Architecture Layer Breadcrumb derived state & jump handlers
  const mermaidScope: BreadcrumbScopeId = useMemo(
    () => inferDiagramPrimaryLayer(active),
    [active]
  );

  const mermaidLayerSummaries = useMemo(
    () =>
      buildLayerSummaries(
        diagrams,
        BLUEPRINT_NODES,
        mermaidScope,
        active ? detectDiagramRelatedLayers(active) : undefined
      ),
    [diagrams, mermaidScope, active]
  );

  const canvasLayerSummaries = useMemo(
    () => buildLayerSummaries(diagrams, BLUEPRINT_NODES, canvasScope),
    [diagrams, canvasScope]
  );

  const mermaidSiblingLeaves: BreadcrumbLeafOption[] = useMemo(() => {
    const candidates = getDiagramsForLayer(diagrams, mermaidScope);
    return candidates.map((d) => ({
      id: d.id,
      label: d.title,
      subtitle: `${projectMap.get(d.projectId)?.name ?? d.projectId} · ${d.kind} · ${d.version}`,
      isPrimary: inferDiagramPrimaryLayer(d) === mermaidScope,
    }));
  }, [diagrams, mermaidScope, projectMap]);

  const mermaidActiveLeaf: BreadcrumbLeafOption | null = active
    ? {
        id: active.id,
        label: active.title,
        subtitle: `${projectMap.get(active.projectId)?.name ?? active.projectId} · ${active.version}`,
      }
    : null;

  const canvasSiblingLeaves: BreadcrumbLeafOption[] = useMemo(() => {
    const rel = resolveRelatedLayers(canvasScope);
    const pool =
      canvasScope === 'system'
        ? BLUEPRINT_NODES
        : BLUEPRINT_NODES.filter((n) => n.layer === canvasScope);
    const effectivePool =
      pool.length > 1
        ? pool
        : BLUEPRINT_NODES.filter((n) => rel.connectedLayerIds.includes(n.layer));
    return effectivePool.map((n) => ({
      id: n.id,
      label: n.label,
      subtitle: `${getArchitectureLayerMeta(n.layer).label} · ${n.subtitle}`,
      isPrimary: n.layer === canvasScope,
    }));
  }, [canvasScope]);

  const canvasActiveLeaf: BreadcrumbLeafOption | null = selectedBpNode
    ? {
        id: selectedBpNode.id,
        label: selectedBpNode.label,
        subtitle: `${getArchitectureLayerMeta(selectedBpNode.layer).label} · ${selectedBpNode.subtitle}`,
      }
    : null;

  const canvasConnectedLayers = useMemo(
    () => new Set(resolveRelatedLayers(canvasScope).connectedLayerIds),
    [canvasScope]
  );

  const ensureDiagramVisibleInLibrary = (targetId: string) => {
    if (!filtered.some((d) => d.id === targetId)) {
      handleResetLibraryFilters();
    }
  };

  const handleSelectMermaidScope = (scope: BreadcrumbScopeId) => {
    const target = resolveTargetDiagramForScope(diagrams, scope);
    if (!target) return;
    ensureDiagramVisibleInLibrary(target.id);
    onSelectDiagram(target.id);
    setClickedMermaidNode(null);
  };

  const handleSelectMermaidLeaf = (diagramId: string) => {
    ensureDiagramVisibleInLibrary(diagramId);
    onSelectDiagram(diagramId);
    setClickedMermaidNode(null);
  };

  const handleTogglePlayTimeline = () => {
    if (isPlayingTimeline) {
      setIsPlayingTimeline(false);
      return;
    }
    setTraceStep((prev) =>
      prev === 0 || (!loopTimeline && prev >= TOTAL_TIMELINE_STEPS) ? 1 : prev
    );
    setIsPlayingTimeline(true);
  };

  const handleSelectTimelineStep = (step: number) => {
    setIsPlayingTimeline(false);
    setTraceStep(step);
    const focusNodeId = getPrimaryFocusNodeForStep(step);
    const targetNode = focusNodeId ? visibleBpNodeMap.get(focusNodeId) : undefined;
    if (targetNode) {
      focusBpNode(targetNode);
    }
  };

  const handlePrevTimelineStep = () => {
    setIsPlayingTimeline(false);
    setTraceStep((prev) => getPreviousTimelineStep(prev, TOTAL_TIMELINE_STEPS));
  };

  const handleNextTimelineStep = () => {
    setIsPlayingTimeline(false);
    setTraceStep((prev) =>
      getNextTimelineStep(prev, TOTAL_TIMELINE_STEPS, true).nextStep
    );
  };

  const handleResetTimeline = () => {
    setIsPlayingTimeline(false);
    setTraceStep(0);
  };

  const handleSelectCanvasScope = (scope: BreadcrumbScopeId) => {
    setCanvasScope(scope);
    setIsPlayingTimeline(false);
    setTraceStep(0);
    if (scope === 'system') {
      setVisibleLayers({
        client: true,
        edge: true,
        control: true,
        runtime: true,
      });
      return;
    }
    const meta = getArchitectureLayerMeta(scope);
    const rel = resolveRelatedLayers(scope);
    setVisibleLayers((prev) => {
      const next = { ...prev };
      for (const layerId of rel.connectedLayerIds) {
        next[layerId] = true;
      }
      return next;
    });
    const targetNode = BLUEPRINT_NODES.find((n) => n.id === meta.primaryBlueprintNodeId);
    if (targetNode) {
      focusBpNode(targetNode);
    } else {
      setSelectedBpNodeId(meta.primaryBlueprintNodeId);
    }
  };

  const handleSelectCanvasLeaf = (nodeId: string) => {
    const targetNode = BLUEPRINT_NODES.find((n) => n.id === nodeId);
    if (!targetNode) return;
    setVisibleLayers((prev) => ({ ...prev, [targetNode.layer]: true }));
    focusBpNode(targetNode);
  };

  const canExportDiagram = surfaceMode === 'canvas' || Boolean(active);

  const handleExportDiagram = async (format: DiagramExportFormat) => {
    setExportMenuOpen(false);
    setExportFeedback(null);

    const targetSvg =
      surfaceMode === 'canvas'
        ? canvasSvgRef.current
        : (mermaidViewportRef.current?.querySelector(
            '[data-testid="mermaid-transform-layer"] svg'
          ) as SVGSVGElement | null);

    if (!targetSvg) {
      setExportFeedback({
        kind: 'error',
        text: 'Diagram is still rendering. Try exporting again in a moment.',
      });
      return;
    }

    const exportTitle =
      surfaceMode === 'canvas'
        ? 'DocAtlas Interactive Architecture Blueprint'
        : active
        ? `${active.title} (${active.version})`
        : 'Architecture Diagram';

    const activeNotesForExport =
      surfaceMode === 'canvas' ? canvasDiagramNotes : mermaidDiagramNotes;

    const pdfDetails: Omit<FormattedDiagramPdfOptions, 'title'> = {
      projectName:
        surfaceMode === 'canvas'
          ? 'DocAtlas Platform Topology'
          : active
          ? projectMap.get(active.projectId)?.name ?? active.projectId
          : 'DocAtlas',
      kind: surfaceMode === 'canvas' ? 'Interactive Architecture Canvas' : active?.kind ?? 'Diagram',
      version: surfaceMode === 'canvas' ? 'v1.4.0' : active?.version,
      updatedAt: surfaceMode === 'canvas' ? '2026-12-11' : active?.updatedAt,
      description:
        surfaceMode === 'canvas'
          ? 'End-to-end telemetry ingestion, adaptive EWMA failover evaluation, zero-copy ring handoff, and durable WAL commits.'
          : active?.description,
      notes: activeNotesForExport,
      timelineSteps: surfaceMode === 'canvas' ? ARCHITECTURE_TIMELINE_STEPS : undefined,
      exportedAt: new Date().toISOString().slice(0, 10),
    };

    setExportingFormat(format);
    try {
      const result = await exportSvgElement(targetSvg, format, {
        title: exportTitle,
        darkMode,
        pdfDetails,
      });
      const kb = (result.byteLength / 1024).toFixed(1);
      const feedbackText =
        format === 'svg'
          ? `Downloaded styled SVG ${result.filename} (${kb} KB, embedded CSS styles)`
          : format === 'pdf'
          ? `Compiled formatted PDF ${result.filename} (${kb} KB · ${activeNotesForExport.length} sticky note${activeNotesForExport.length === 1 ? '' : 's'} included)`
          : `Downloaded ${result.filename} (${kb} KB)`;
      setExportFeedback({
        kind: 'ok',
        text: feedbackText,
      });
      window.setTimeout(() => {
        setExportFeedback((curr) => (curr?.text === feedbackText ? null : curr));
      }, 3600);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to export diagram.';
      setExportFeedback({ kind: 'error', text: msg });
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-extrabold tracking-[-0.025em] text-slate-900 dark:text-slate-50">
            Interactive Architecture & Sequence Diagrams
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Pan, zoom, and inspect clickable Mermaid diagrams or step through live system flows on the Interactive Canvas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switch: Mermaid Live vs Interactive Canvas */}
          <div
            role="group"
            aria-label="Diagram workspace mode"
            className="inline-flex items-center p-1 rounded-full glass-inset"
          >
            <button
              type="button"
              aria-pressed={surfaceMode === 'mermaid'}
              onClick={() => setSurfaceMode('mermaid')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                surfaceMode === 'mermaid'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              Mermaid Studio
            </button>
            <button
              type="button"
              aria-pressed={surfaceMode === 'canvas'}
              onClick={() => setSurfaceMode('canvas')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                surfaceMode === 'canvas'
                  ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Workflow className="w-3.5 h-3.5" />
              Interactive Canvas
            </button>
          </div>

          {surfaceMode === 'mermaid' && (
            <button
              type="button"
              onClick={() => setShowEditor((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              {showEditor ? 'Hide Source' : 'Edit Source'}
            </button>
          )}

          {/* Save Active Diagram to Categorized Collection */}
          {(active || diagrams[0]) && (
            <BookmarkCollectionPicker
              item={(() => {
                const targetDiag = active ?? diagrams[0];
                const projName =
                  projectMap.get(targetDiag.projectId)?.name ?? targetDiag.projectId;
                return {
                  kind: 'diagram',
                  targetId: targetDiag.id,
                  projectId: targetDiag.projectId,
                  projectName: projName,
                  title: targetDiag.title,
                  subtitle: `${projName} · ${targetDiag.kind}`,
                };
              })()}
              {...bookmarkController}
            />
          )}

          {/* Dedicated One-Click Styled SVG Vector Export Button */}
          <button
            type="button"
            disabled={!canExportDiagram || exportingFormat !== null}
            aria-label="Download architecture diagram as styled SVG with embedded CSS"
            title="One-click download as standalone styled SVG vector graphic with embedded CSS styles"
            data-testid="diagram-styled-svg-btn"
            onClick={() => handleExportDiagram('svg')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-45 shadow-sm m3-interactive whitespace-nowrap"
          >
            {exportingFormat === 'svg' ? (
              <Download className="w-3.5 h-3.5 animate-pulse" />
            ) : (
              <FileCode2 className="w-3.5 h-3.5" />
            )}
            <span>
              {exportingFormat === 'svg' ? 'Exporting SVG...' : 'Styled SVG'}
            </span>
          </button>

          {/* Dedicated One-Click Formatted PDF Compiler Button */}
          <button
            type="button"
            disabled={!canExportDiagram || exportingFormat !== null}
            aria-label="Export formatted PDF with active architecture diagram and node sticky notes"
            title="Compile the active architecture diagram and its Markdown sticky notes into a formatted PDF document"
            data-testid="diagram-formatted-pdf-btn"
            onClick={() => handleExportDiagram('pdf')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-800 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-white/10 disabled:opacity-45 m3-interactive whitespace-nowrap"
          >
            {exportingFormat === 'pdf' ? (
              <Download className="w-3.5 h-3.5 animate-pulse text-[var(--accent)]" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
            )}
            <span>
              {exportingFormat === 'pdf' ? 'Compiling PDF...' : 'Export PDF'}
            </span>
          </button>

          {/* Export Diagram Dropdown Menu (SVG / PNG / PDF) */}
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              disabled={!canExportDiagram || exportingFormat !== null}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              aria-label="Export diagram"
              data-testid="diagram-export-trigger"
              onClick={() => setExportMenuOpen((open) => !open)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 disabled:opacity-45 m3-interactive whitespace-nowrap"
            >
              {exportFeedback?.kind === 'ok' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>
                {exportingFormat
                  ? `Exporting ${exportingFormat.toUpperCase()}...`
                  : exportFeedback?.kind === 'ok'
                  ? 'Exported'
                  : 'Export'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  exportMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                aria-label="Export diagram format"
                data-testid="diagram-export-menu"
                className="absolute right-0 mt-2 w-60 p-1.5 rounded-2xl glass-modal shadow-xl z-40 space-y-0.5"
              >
                <div className="px-2.5 py-1.5 border-b border-slate-200/60 dark:border-white/10">
                  <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                    Export Diagram
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {surfaceMode === 'canvas'
                      ? 'Interactive Canvas'
                      : active?.title ?? 'Selected diagram'}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  data-testid="diagram-export-svg"
                  onClick={() => handleExportDiagram('svg')}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-xl hover:bg-slate-900/6 dark:hover:bg-white/10 transition-colors"
                >
                  <FileCode2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Download SVG
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Standalone scalable vector (.svg)
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  data-testid="diagram-export-png"
                  onClick={() => handleExportDiagram('png')}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-xl hover:bg-slate-900/6 dark:hover:bg-white/10 transition-colors"
                >
                  <FileImage className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Download PNG
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      High-DPI 2x raster image (.png)
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  data-testid="diagram-export-pdf"
                  onClick={() => handleExportDiagram('pdf')}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left rounded-xl hover:bg-slate-900/6 dark:hover:bg-white/10 transition-colors"
                >
                  <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Download Formatted PDF
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Compiled diagram + sticky notes (.pdf)
                    </p>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {exportFeedback && (
        <div
          role="status"
          aria-live="polite"
          data-testid="diagram-export-status"
          className={`px-4 py-2.5 rounded-2xl text-xs font-medium flex items-center justify-between gap-3 ${
            exportFeedback.kind === 'ok'
              ? 'glass-surface text-emerald-700 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
          }`}
        >
          <span>{exportFeedback.text}</span>
          <button
            type="button"
            onClick={() => setExportFeedback(null)}
            aria-label="Dismiss export notification"
            className="text-current opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {surfaceMode === 'canvas' ? (
        /* Interactive Architecture Canvas with Layer Filters & Request Trace Stepper */
        <div className="space-y-5">
          {/* Layer Toggles & Trace Stepper Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-[24px] glass-surface">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mr-1">
                <Layers className="w-3.5 h-3.5" />
                Layers:
              </span>
              {(
                [
                  { id: 'client', label: 'Client SDK' },
                  { id: 'edge', label: 'Edge Gateway' },
                  { id: 'control', label: 'Control Plane' },
                  { id: 'runtime', label: 'Rust Runtime' },
                ] as const
              ).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={visibleLayers[l.id]}
                  onClick={() => toggleLayer(l.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full border m3-interactive whitespace-nowrap ${
                    visibleLayers[l.id]
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-slate-200/70 dark:border-white/10 glass-inset text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={showCanvasStickyNotes}
                data-testid="toggle-canvas-sticky-notes"
                onClick={() => setShowCanvasStickyNotes((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border m3-interactive whitespace-nowrap ${
                  showCanvasStickyNotes
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200/70 dark:border-white/10 glass-inset text-slate-600 dark:text-slate-300'
                }`}
              >
                <StickyNote className="w-3.5 h-3.5" />
                Sticky Notes ({canvasDiagramNotes.length})
              </button>

              <button
                type="button"
                onClick={handleTogglePlayTimeline}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
              >
                {isPlayingTimeline ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause Timeline</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>{traceStep === 0 ? 'Start Flow Timeline' : 'Resume Timeline'}</span>
                  </>
                )}
              </button>
              {traceStep > 0 && (
                <button
                  type="button"
                  onClick={handleResetTimeline}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive"
                >
                  Reset Trace
                </button>
              )}
            </div>
          </div>

          {/* Step-by-Step Interactive Architecture Timeline Player */}
          <DiagramTimelinePlayer
            activeStep={traceStep}
            isPlaying={isPlayingTimeline}
            playbackSpeed={playbackSpeed}
            loopEnabled={loopTimeline}
            steps={ARCHITECTURE_TIMELINE_STEPS}
            onTogglePlay={handleTogglePlayTimeline}
            onStepSelect={handleSelectTimelineStep}
            onPrevStep={handlePrevTimelineStep}
            onNextStep={handleNextTimelineStep}
            onReset={handleResetTimeline}
            onSpeedChange={setPlaybackSpeed}
            onToggleLoop={() => setLoopTimeline((v) => !v)}
          />

          {/* Interactive Architecture Layer Breadcrumb Navigation above Canvas */}
          <DiagramLayerBreadcrumbs
            surfaceMode="canvas"
            activeScope={canvasScope}
            layerSummaries={canvasLayerSummaries}
            activeLeaf={canvasActiveLeaf}
            siblingLeaves={canvasSiblingLeaves}
            onSelectScope={handleSelectCanvasScope}
            onSelectLeaf={handleSelectCanvasLeaf}
          />

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">
            {/* Interactive Architecture SVG with Pan, Zoom In, Zoom Out, Mini-Map & Sticky Notes */}
            <BlueprintCanvasViewport
              title="Interactive Architecture Blueprint"
              svgRef={canvasSvgRef}
              focusRequest={bpFocusRequest}
              minimapSpec={canvasMinimapSpec}
            >
              {({ shouldIgnoreNodeClick }) => (
                <svg
                  ref={canvasSvgRef}
                  viewBox="0 -74 1080 478"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Interactive architecture diagram canvas"
                  data-testid="interactive-architecture-canvas"
                >
                  <defs>
                    <marker
                      id="bp-arrow"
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
                      id="bp-arrow-active"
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

                  {/* Edges */}
                  {visibleBpEdges.map((edge) => {
                    const from = visibleBpNodeMap.get(edge.from);
                    const to = visibleBpNodeMap.get(edge.to);
                    if (!from || !to) return null;

                    const edgeTimelineState = computeEdgeTimelineState(edge.stepIndex, traceStep);
                    const isStepActive = edgeTimelineState === 'active';
                    const isCompletedEdge = edgeTimelineState === 'completed';
                    const isUpcomingEdge = edgeTimelineState === 'upcoming';
                    const isNodeConnected =
                      traceStep === 0 &&
                      (edge.from === selectedBpNode?.id || edge.to === selectedBpNode?.id);
                    const highlighted = isStepActive || isNodeConnected;
                    const isDistantFromScope =
                      canvasScope !== 'system' &&
                      from.layer !== canvasScope &&
                      to.layer !== canvasScope;

                    const isVertical = from.x === to.x;
                    const x1 = isVertical ? from.x : from.x + 84;
                    const y1 = isVertical ? from.y + 30 : from.y;
                    const x2 = isVertical ? to.x : to.x - 88;
                    const y2 = isVertical ? to.y - 34 : to.y;
                    const midX = (x1 + x2) / 2;
                    const midY = (y1 + y2) / 2;
                    const d = isVertical
                      ? `M ${x1} ${y1} L ${x2} ${y2}`
                      : `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;

                    const labelX = isVertical ? x1 + 10 : midX;
                    const labelY = isVertical ? midY + 4 : midY - 12;
                    const labelW = edge.label.length * 6.4 + 14;
                    const packetDurSec =
                      playbackSpeed === '2x' ? '0.65s' : playbackSpeed === '0.5x' ? '1.8s' : '1.05s';

                    return (
                      <g
                        key={edge.id}
                        data-testid={`bp-edge-${edge.id}`}
                        data-timeline-state={edgeTimelineState}
                        className={
                          isUpcomingEdge
                            ? 'opacity-35 transition-opacity duration-200'
                            : isDistantFromScope && !highlighted && !isCompletedEdge
                            ? 'opacity-45 transition-opacity duration-200'
                            : 'transition-opacity duration-200'
                        }
                      >
                        <path
                          id={`bp-edge-path-${edge.id}`}
                          d={d}
                          fill="none"
                          strokeWidth={highlighted ? 2.6 : isCompletedEdge ? 2 : 1.5}
                          strokeDasharray={edge.dashed ? '5 4' : undefined}
                          markerEnd={
                            highlighted || isCompletedEdge
                              ? 'url(#bp-arrow-active)'
                              : 'url(#bp-arrow)'
                          }
                          style={
                            highlighted || isCompletedEdge ? { stroke: 'var(--accent)' } : undefined
                          }
                          className={
                            highlighted
                              ? 'transition-all duration-200'
                              : isCompletedEdge
                              ? 'bp-edge-completed transition-all duration-200'
                              : 'stroke-slate-300 dark:stroke-slate-700'
                          }
                        />
                        {highlighted && (
                          <path
                            d={d}
                            fill="none"
                            strokeWidth={2.6}
                            strokeDasharray="8 6"
                            style={{ stroke: 'var(--accent)', opacity: 0.72 }}
                            className="bp-edge-flow pointer-events-none"
                          />
                        )}
                        {isStepActive && (
                          <g
                            data-testid={`bp-edge-packet-${edge.id}`}
                            className="pointer-events-none"
                          >
                            <circle
                              r="8"
                              style={{ fill: 'var(--accent)', opacity: 0.25 }}
                            >
                              <animateMotion
                                dur={packetDurSec}
                                repeatCount="indefinite"
                                keyPoints="0;1"
                                keyTimes="0;1"
                              >
                                <mpath href={`#bp-edge-path-${edge.id}`} />
                              </animateMotion>
                            </circle>
                            <circle
                              r="4.2"
                              style={{ fill: 'var(--accent)' }}
                              className="bp-timeline-orb-glow"
                            >
                              <animateMotion
                                dur={packetDurSec}
                                repeatCount="indefinite"
                                keyPoints="0;1"
                                keyTimes="0;1"
                              >
                                <mpath href={`#bp-edge-path-${edge.id}`} />
                              </animateMotion>
                            </circle>
                          </g>
                        )}
                        <rect
                          x={isVertical ? labelX - 4 : labelX - labelW / 2}
                          y={labelY - 11}
                          width={labelW}
                          height={15}
                          rx={3}
                          className="fill-white dark:fill-[#0f172a]"
                        />
                        <text
                          x={labelX}
                          y={labelY}
                          textAnchor={isVertical ? 'start' : 'middle'}
                          className={`text-[10.5px] font-mono ${
                            highlighted || isCompletedEdge
                              ? 'fill-[var(--accent)] font-semibold'
                              : 'fill-slate-500 dark:fill-slate-400'
                          }`}
                        >
                          {edge.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Interactive Service Nodes */}
                  {visibleBpNodes.map((node) => {
                    const isSelected = node.id === selectedBpNode?.id;
                    const nodeTimelineState = computeNodeTimelineState(node.id, traceStep);
                    const isInFocusedLayer =
                      canvasScope !== 'system' && node.layer === canvasScope;
                    const isDistantLayer =
                      canvasScope !== 'system' && !canvasConnectedLayers.has(node.layer);
                    const isInTraceStep = nodeTimelineState === 'active';
                    const isCompletedNode = nodeTimelineState === 'completed';
                    const isUpcomingNode = nodeTimelineState === 'upcoming';
                    const activeBorder =
                      isSelected || isInTraceStep || isCompletedNode || isInFocusedLayer;

                    return (
                      <g
                        key={node.id}
                        data-testid={`bp-node-${node.id}`}
                        data-bp-node-id={node.id}
                        data-selected={isSelected ? 'true' : 'false'}
                        data-timeline-state={nodeTimelineState}
                        transform={`translate(${node.x - 84}, ${node.y - 29})`}
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect ${node.label}`}
                        onClick={() => {
                          if (!shouldIgnoreNodeClick()) {
                            focusBpNode(node);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            focusBpNode(node);
                          }
                        }}
                        className={`bp-node-group cursor-pointer focus:outline-none ${
                          isUpcomingNode && !isSelected
                            ? 'opacity-45 hover:opacity-100'
                            : isDistantLayer && !isSelected
                            ? 'opacity-55 hover:opacity-100'
                            : ''
                        }`}
                      >
                        {(isSelected || isInTraceStep) && (
                          <rect
                            x={-6}
                            y={-6}
                            width="180"
                            height="70"
                            rx="12"
                            fill="none"
                            strokeWidth="2"
                            style={{ stroke: 'var(--accent)' }}
                            className="bp-node-highlight-ring pointer-events-none"
                          />
                        )}
                        <rect
                          width="168"
                          height="58"
                          rx="8"
                          strokeWidth={
                            isSelected || isInTraceStep
                              ? 2.2
                              : isCompletedNode || isInFocusedLayer
                              ? 1.7
                              : 1
                          }
                          style={
                            activeBorder
                              ? {
                                  stroke: 'var(--accent)',
                                  fill:
                                    isSelected || isInTraceStep
                                      ? 'var(--accent-soft)'
                                      : undefined,
                                }
                              : undefined
                          }
                          className={
                            isSelected || isInTraceStep
                              ? 'transition-all duration-200'
                              : 'fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700 transition-all duration-200'
                          }
                        />
                        {isSelected && (
                          <circle
                            cx="154"
                            cy="14"
                            r="3.5"
                            style={{ fill: 'var(--accent)' }}
                          />
                        )}
                        {(() => {
                          const nodeNoteCount = getNotesForNode(
                            nodeNotes,
                            'canvas',
                            'interactive-architecture-blueprint',
                            node.id
                          ).length;
                          if (nodeNoteCount === 0) return null;
                          return (
                            <g
                              data-testid={`bp-node-note-badge-${node.id}`}
                              transform={`translate(${isSelected ? 132 : 146}, 7)`}
                            >
                              <rect
                                width="16"
                                height="14"
                                rx="4"
                                className="fill-amber-400/90 stroke-amber-600/80"
                                strokeWidth="1"
                              />
                              <text
                                x="8"
                                y="10"
                                textAnchor="middle"
                                className="fill-amber-950 text-[9px] font-mono font-bold"
                              >
                                {nodeNoteCount}
                              </text>
                            </g>
                          );
                        })()}
                        <text
                          x="12"
                          y="24"
                          className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
                        >
                          {node.label}
                        </text>
                        <text
                          x="12"
                          y="42"
                          className="fill-slate-500 dark:fill-slate-400 text-[10.5px] font-mono"
                        >
                          {node.subtitle}
                        </text>
                      </g>
                    );
                  })}

                  {/* Pinned Markdown Sticky Notes anchored cleanly above/below annotated nodes */}
                  {showCanvasStickyNotes &&
                    visibleBpNodes.map((node) => {
                      const pinnedNotes = getNotesForNode(
                        nodeNotes,
                        'canvas',
                        'interactive-architecture-blueprint',
                        node.id
                      ).filter((note) => note.pinnedOnCanvas);
                      if (pinnedNotes.length === 0) return null;

                      const leadNote = pinnedNotes[0];
                      const colorMeta = STICKY_NOTE_COLOR_META[leadNote.color];
                      const isBottomRow = node.y > 200;
                      const cardW = 180;
                      const cardH = 96;
                      const cardX = node.x - cardW / 2;
                      const cardY = isBottomRow ? 296 : node.y < 120 ? -64 : 18;
                      const tetherStartY = isBottomRow ? node.y + 29 : node.y - 29;
                      const tetherEndY = isBottomRow ? cardY : cardY + cardH;

                      return (
                        <g
                          key={`sticky-${node.id}`}
                          data-testid={`bp-sticky-note-${node.id}`}
                        >
                          <line
                            x1={node.x}
                            y1={tetherStartY}
                            x2={node.x}
                            y2={tetherEndY}
                            stroke={colorMeta.svgStroke}
                            strokeWidth="1.4"
                            strokeDasharray="3 3"
                            opacity="0.75"
                          />
                          <foreignObject x={cardX} y={cardY} width={cardW} height={cardH}>
                            <div
                              data-sticky-card="true"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                focusBpNode(node);
                              }}
                              className={`w-full h-full rounded-xl border p-2 shadow-sm overflow-hidden cursor-pointer flex flex-col justify-start ${colorMeta.surfaceClass}`}
                            >
                              <div className="flex items-center justify-between gap-1.5 border-b border-current/15 pb-0.5 shrink-0">
                                <span className="text-[10px] font-bold truncate">
                                  {leadNote.title}
                                </span>
                                {pinnedNotes.length > 1 && (
                                  <span className="text-[9px] font-mono font-bold tabular-nums opacity-80 shrink-0">
                                    +{pinnedNotes.length - 1}
                                  </span>
                                )}
                              </div>
                              <div className="pt-1 overflow-hidden flex-1">
                                <SimpleMarkdownView markdown={leadNote.markdown} compact />
                              </div>
                            </div>
                          </foreignObject>
                        </g>
                      );
                    })}
                </svg>
              )}
            </BlueprintCanvasViewport>

            {/* Interactive Node Inspector Panel */}
            {selectedBpNode && (
              <aside className="p-5 rounded-[28px] glass-surface space-y-4">
                <div>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {getArchitectureLayerMeta(selectedBpNode.layer).label} ·{' '}
                    {selectedBpNode.subtitle} · {selectedBpNode.protocol}
                  </p>
                  <h2 className="mt-1 text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                    {selectedBpNode.label}
                  </h2>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {selectedBpNode.details}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 space-y-2 text-xs">
                  <h3 className="font-semibold text-slate-800 dark:text-slate-200">
                    Connected Channels
                  </h3>
                  <ul className="space-y-1.5">
                    {visibleBpEdges
                      .filter(
                        (e) => e.from === selectedBpNode.id || e.to === selectedBpNode.id
                      )
                      .map((e) => {
                        const peerId = e.from === selectedBpNode.id ? e.to : e.from;
                        const peer = visibleBpNodeMap.get(peerId);
                        return (
                          <li key={e.id} className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (peer) {
                                  focusBpNode(peer);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[var(--accent)]"
                            >
                              <ArrowRight className="w-3 h-3" />
                              {peer?.label}
                            </button>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {e.label}
                            </span>
                          </li>
                        );
                      })}
                  </ul>
                </div>

                <DiagramNodeNotesPanel
                  surface="canvas"
                  diagramId="interactive-architecture-blueprint"
                  nodeId={selectedBpNode.id}
                  nodeLabel={selectedBpNode.label}
                  notes={selectedBpNodeNotes}
                  showPinControl
                  onSaveNote={handleSaveNodeNote}
                  onDeleteNote={handleDeleteNodeNote}
                  onTogglePin={handleTogglePinNodeNote}
                />

                <button
                  type="button"
                  onClick={() => onNavigateDoc(selectedBpNode.docId, selectedBpNode.projectId)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive"
                >
                  Open Module Documentation
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </aside>
            )}
          </div>

          <DiagramMarkdownBadgePanel
            diagram={{
              id: 'interactive-architecture-blueprint',
              title: 'DocAtlas Interactive Architecture Blueprint',
              projectId: 'aether-core',
              kind: 'architecture',
              version: 'v1.2.0',
              description: 'Live multi-repo topology canvas with adaptive failover trace.',
              updatedAt: '2026-12-03',
              mermaidCode: '',
              linkedDocIds: [],
            }}
            projectSlug="org/aether-core"
            accent={accent}
            darkMode={darkMode}
          />
        </div>
      ) : (
        /* Mermaid Studio Mode */
        <>
          {/* Tag, Category, Tier, Project & Protocol Filtering Bar */}
          <div
            data-testid="diagram-filter-bar"
            className="rounded-[24px] glass-surface p-4 space-y-3"
          >
            {/* Row 1: Search, Category Switch, Pinned & Match Counter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search diagrams, components, or Mermaid nodes..."
                  aria-label="Search architecture diagrams"
                  data-testid="diagram-search-input"
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear diagram search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 z-10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Diagram category filter"
                className="inline-flex flex-wrap items-center p-1 rounded-full glass-inset"
              >
                {(['all', 'architecture', 'sequence', 'dataflow'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    data-testid={`diagram-category-${kind}`}
                    aria-pressed={kindFilter === kind}
                    onClick={() => setKindFilter(kind)}
                    className={`px-3 py-1 text-xs font-semibold rounded-full capitalize m3-interactive whitespace-nowrap ${
                      kindFilter === kind
                        ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {kind}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="diagram-pinned-only-toggle"
                  aria-pressed={pinnedOnly}
                  onClick={() => setPinnedOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                    pinnedOnly
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                  Pinned Only
                  <span className="font-mono tabular-nums opacity-85">({pinnedIds.length})</span>
                </button>

                <span
                  data-testid="diagram-match-count"
                  className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
                >
                  {filtered.length} of {diagrams.length} diagrams
                </span>

                {hasActiveFilters && (
                  <button
                    type="button"
                    data-testid="diagram-filter-reset"
                    onClick={handleResetLibraryFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Tier, Project & Protocol Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 border-t border-slate-200/60 dark:border-white/10">
              <label className="flex items-center gap-2 px-3 py-1.5 rounded-full glass-inset text-xs">
                <Layers className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  Tier:
                </span>
                <select
                  aria-label="Filter diagrams by architecture tier"
                  data-testid="diagram-tier-filter"
                  value={tierFilter}
                  onChange={(e) =>
                    setTierFilter(e.target.value as 'all' | ArchitectureLayerId)
                  }
                  className={`flex-1 min-w-0 bg-transparent text-xs font-semibold focus:outline-none cursor-pointer ${
                    tierFilter !== 'all'
                      ? 'text-[var(--accent)]'
                      : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <option value="all" className="bg-white dark:bg-slate-900">
                    All Tiers ({diagrams.length})
                  </option>
                  {availableTiers.map((tier) => (
                    <option
                      key={tier.id}
                      value={tier.id}
                      className="bg-white dark:bg-slate-900"
                    >
                      {tier.shortLabel} ({tier.count})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 px-3 py-1.5 rounded-full glass-inset text-xs">
                <FolderGit2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  Project:
                </span>
                <select
                  aria-label="Filter diagrams by repository project"
                  data-testid="diagram-project-filter"
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className={`flex-1 min-w-0 bg-transparent text-xs font-semibold focus:outline-none cursor-pointer ${
                    projectFilter !== 'all'
                      ? 'text-[var(--accent)]'
                      : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <option value="all" className="bg-white dark:bg-slate-900">
                    All Projects ({diagrams.length})
                  </option>
                  {availableProjects.map((proj) => (
                    <option
                      key={proj.id}
                      value={proj.id}
                      className="bg-white dark:bg-slate-900"
                    >
                      {proj.name} ({proj.count})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 px-3 py-1.5 rounded-full glass-inset text-xs">
                <Network className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  Protocol:
                </span>
                <select
                  aria-label="Filter diagrams by protocol"
                  data-testid="diagram-protocol-filter"
                  value={protocolFilter}
                  onChange={(e) => setProtocolFilter(e.target.value)}
                  className={`flex-1 min-w-0 bg-transparent text-xs font-semibold focus:outline-none cursor-pointer ${
                    protocolFilter !== 'all'
                      ? 'text-[var(--accent)]'
                      : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <option value="all" className="bg-white dark:bg-slate-900">
                    All Protocols ({availableProtocols.length})
                  </option>
                  {availableProtocols.map((item) => (
                    <option
                      key={item.protocol}
                      value={item.protocol}
                      className="bg-white dark:bg-slate-900"
                    >
                      {item.protocol} ({item.count})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Row 3: Component Tag Filter Strip */}
            {availableTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/60 dark:border-white/10">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                  <Tag className="w-3 h-3 text-[var(--accent)]" />
                  Tags:
                </span>
                {availableTags.map(({ tag, count }) => {
                  const isTagSelected = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      data-testid={`diagram-tag-${tag}`}
                      aria-pressed={isTagSelected}
                      onClick={() => handleToggleTag(tag)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full m3-interactive whitespace-nowrap ${
                        isTagSelected
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                          : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                      }`}
                    >
                      <span>{tag}</span>
                      <span className="font-mono text-[10px] tabular-nums opacity-75">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Diagram Selector Library Cards with Pinning & Mermaid Thumbnail Previews */}
          {filtered.length === 0 ? (
            <div
              data-testid="diagram-empty-state"
              className="rounded-[24px] glass-surface px-6 py-10 text-center space-y-3"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No architecture diagrams match your current filters.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pinnedOnly && pinnedIds.length === 0
                  ? 'You have not pinned any diagrams yet. Click the pin icon on any diagram card to keep it at the top of your library.'
                  : 'Try clearing a component tag or broadening your search keyword.'}
              </p>
              <button
                type="button"
                onClick={handleResetLibraryFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] m3-interactive"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset filters
              </button>
            </div>
          ) : (
            <div
              data-testid="diagram-library-grid"
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
            >
              {filtered.map((item) => {
                const isSelected = item.id === active?.id;
                const isPinned = pinnedSet.has(item.id);
                const proj = projectMap.get(item.projectId);
                const previewMeta = parseMermaidThumbnailPreview(item.mermaidCode);
                const tierLabel = getDiagramTierLabel(item);
                const protocols = detectDiagramProtocols(item);
                return (
                  <div
                    key={item.id}
                    data-testid={`diagram-card-${item.id}`}
                    data-pinned={isPinned ? 'true' : 'false'}
                    className={`relative p-4 rounded-[22px] m3-interactive flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'glass-surface ring-2 ring-[var(--accent-border)] bg-[var(--accent-soft)]'
                        : 'glass-surface hover:bg-white/80 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDiagram(item.id);
                          setClickedMermaidNode(null);
                        }}
                        className="text-left min-w-0 flex-1 focus:outline-none focus-visible:underline"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {isPinned && (
                            <>
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                                <Pin className="w-3 h-3 fill-current" aria-hidden="true" />
                                Pinned
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="capitalize font-semibold text-[var(--accent)]">
                            {item.kind}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono truncate">
                            {proj?.name} · {tierLabel} · {item.version}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {item.title}
                        </p>
                        <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {previewMeta.nodes.length} nodes · {previewMeta.edges.length} flows
                          {protocols.length > 0 ? ` · ${protocols.slice(0, 2).join(', ')}` : ''}
                        </p>
                      </button>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid={`diagram-pin-${item.id}`}
                          aria-pressed={isPinned}
                          aria-label={
                            isPinned
                              ? `Unpin ${item.title}`
                              : `Pin ${item.title} to top of library`
                          }
                          title={isPinned ? 'Unpin diagram' : 'Pin diagram to top'}
                          onClick={() => handleTogglePin(item.id)}
                          className={`p-1.5 rounded-full m3-interactive ${
                            isPinned
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30'
                              : 'glass-inset text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
                        </button>

                        <button
                          type="button"
                          tabIndex={-1}
                          aria-label={`Open ${item.title}`}
                          onClick={() => {
                            onSelectDiagram(item.id);
                            setClickedMermaidNode(null);
                          }}
                          className="focus:outline-none"
                        >
                          <MermaidDiagramThumbnail
                            code={item.mermaidCode}
                            diagramId={item.id}
                            title={item.title}
                            isSelected={isSelected}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {item.description}
                      </p>
                      {item.tags && item.tags.length > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.tags.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Interactive Architecture Layer Breadcrumb Navigation above Mermaid Canvas */}
          <DiagramLayerBreadcrumbs
            surfaceMode="mermaid"
            activeScope={mermaidScope}
            layerSummaries={mermaidLayerSummaries}
            activeLeaf={mermaidActiveLeaf}
            siblingLeaves={mermaidSiblingLeaves}
            activeDiagram={active}
            onSelectScope={handleSelectMermaidScope}
            onSelectLeaf={handleSelectMermaidLeaf}
          />

          {active && (
            <>
              <div
                className={`grid grid-cols-1 ${
                  showEditor ? 'xl:grid-cols-[1.25fr_0.75fr]' : ''
                } gap-6 items-start`}
              >
                {/* Live Interactive Mermaid Viewport */}
                <div ref={mermaidViewportRef} className="space-y-4 min-w-0">
                  <MermaidRenderer
                    code={active.mermaidCode}
                    darkMode={darkMode}
                    accent={accent}
                    title={`${active.title} (${active.version})`}
                    diagramKey={active.id}
                    docPages={docPages}
                    projects={projects}
                    selectedNodeLabel={clickedMermaidNode ? clickedMermaidNode.label : null}
                    annotatedNodeKeys={mermaidAnnotatedNodeKeys}
                    onNodeClick={handleMermaidNodeClick}
                  />

                  {/* Quick Jump Strip for Mermaid Nodes with Sticky Notes */}
                  {mermaidDiagramNotes.length > 0 && (
                    <div
                      data-testid="mermaid-annotated-nodes-strip"
                      className="px-4 py-2.5 rounded-2xl glass-surface flex flex-wrap items-center gap-2 text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                        <StickyNote className="w-3.5 h-3.5" />
                        Annotated Nodes:
                      </span>
                      {Array.from(
                        new Map(mermaidDiagramNotes.map((n) => [n.nodeId, n])).values()
                      ).map((note) => (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => handleMermaidNodeClick(note.nodeLabel)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full border m3-interactive ${
                            clickedMermaidNode?.label.toLowerCase() === note.nodeId
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : STICKY_NOTE_COLOR_META[note.color].badgeClass
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full border ${
                              STICKY_NOTE_COLOR_META[note.color].swatchClass
                            }`}
                          />
                          <span>{note.nodeLabel}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Clicked Mermaid Node Inspector & Sticky Notes */}
                  {clickedMermaidNode && (
                    <div
                      role="status"
                      data-testid="mermaid-selected-node-inspector"
                      className="p-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                            Selected Diagram Node
                          </p>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {clickedMermaidNode.label}
                          </p>
                          {clickedMermaidNode.matchedDoc && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              Linked module: {clickedMermaidNode.matchedDoc.title} (
                              {clickedMermaidNode.matchedDoc.engine})
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {clickedMermaidNode.matchedDoc && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigateDoc(
                                  clickedMermaidNode.matchedDoc!.id,
                                  clickedMermaidNode.matchedDoc!.projectId
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
                            >
                              Open Module Docs
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setClickedMermaidNode(null)}
                            className="text-xs text-slate-600 dark:text-slate-300 underline"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>

                      <DiagramNodeNotesPanel
                        surface="mermaid"
                        diagramId={active.id}
                        nodeId={clickedMermaidNode.label}
                        nodeLabel={clickedMermaidNode.label}
                        notes={selectedMermaidNodeNotes}
                        onSaveNote={handleSaveNodeNote}
                        onDeleteNote={handleDeleteNodeNote}
                      />
                    </div>
                  )}

                  {/* Linked Documentation Modules */}
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Cross-referenced modules:
                      </span>
                      {active.linkedDocIds.map((docId) => {
                        const doc = docMap.get(docId);
                        if (!doc) return null;
                        return (
                          <button
                            key={docId}
                            type="button"
                            onClick={() => onNavigateDoc(doc.id, doc.projectId)}
                            className="inline-flex items-center gap-1 font-mono text-[var(--accent)] hover:underline whitespace-nowrap"
                          >
                            {doc.title}
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Updated {active.updatedAt}
                    </span>
                  </div>
                </div>

                {/* Live Mermaid Source Editor */}
                {showEditor && (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#0f172a] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between gap-2">
                      <label
                        htmlFor="mermaid-live-editor"
                        className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Mermaid Source (Live Preview)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDiagramCode(
                            active.id,
                            initialSnapshots[active.id] ?? active.mermaidCode
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>
                    <textarea
                      id="mermaid-live-editor"
                      rows={16}
                      spellCheck={false}
                      value={active.mermaidCode}
                      onChange={(e) => onUpdateDiagramCode(active.id, e.target.value)}
                      className="w-full p-4 text-xs font-mono leading-relaxed bg-white dark:bg-[#0b1120] text-slate-800 dark:text-slate-200 focus:outline-none resize-y"
                    />
                  </div>
                )}
              </div>

              {/* Quick-Copy README Markdown Badge & Live SVG Embed Generator */}
              <DiagramMarkdownBadgePanel
                diagram={active}
                projectSlug={projectMap.get(active.projectId)?.slug}
                accent={accent}
                darkMode={darkMode}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
