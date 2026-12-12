import type { DiagramItem } from '../types/docs';

export type ArchitectureLayerId = 'client' | 'edge' | 'control' | 'runtime';
export type BreadcrumbScopeId = 'system' | ArchitectureLayerId;

export interface ArchitectureLayerMeta {
  id: ArchitectureLayerId;
  order: number;
  label: string;
  shortLabel: string;
  projectId: string;
  engineLabel: string;
  summary: string;
  upstreamLayerId: ArchitectureLayerId | null;
  downstreamLayerId: ArchitectureLayerId | null;
  primaryDiagramId: string;
  primaryBlueprintNodeId: string;
  keywords: string[];
}

export const ARCHITECTURE_LAYERS: readonly ArchitectureLayerMeta[] = [
  {
    id: 'client',
    order: 1,
    label: 'Client SDK',
    shortLabel: 'L1 · Client SDK',
    projectId: 'pypulse-sdk',
    engineLabel: 'Sphinx · Python 3.12',
    summary: 'Async telemetry ingestion, bounded queues, and backpressure sampling.',
    upstreamLayerId: null,
    downstreamLayerId: 'edge',
    primaryDiagramId: 'diag-pypulse-backpressure',
    primaryBlueprintNodeId: 'bp-pypulse',
    keywords: ['pypulse', 'sdk', 'client', 'backpressure', 'sphinx'],
  },
  {
    id: 'edge',
    order: 2,
    label: 'Edge Gateway',
    shortLabel: 'L2 · Edge Gateway',
    projectId: 'nexus-gateway',
    engineLabel: 'OpenAPI 3.1 · Protobuf',
    summary: 'TLS termination, Ed25519 bearer verification, and adaptive failover cutover.',
    upstreamLayerId: 'client',
    downstreamLayerId: 'control',
    primaryDiagramId: 'diag-failover-seq',
    primaryBlueprintNodeId: 'bp-nexus',
    keywords: ['nexus', 'gateway', 'edge', 'failover', 'openapi'],
  },
  {
    id: 'control',
    order: 3,
    label: 'Control Plane',
    shortLabel: 'L3 · Control Plane',
    projectId: 'aether-core',
    engineLabel: 'Zensical · Go / TypeScript',
    summary: 'EWMA route scoring, cross-reference validation, and canary doc pipelines.',
    upstreamLayerId: 'edge',
    downstreamLayerId: 'runtime',
    primaryDiagramId: 'diag-doc-pipeline',
    primaryBlueprintNodeId: 'bp-aether',
    keywords: ['aether', 'control', 'pipeline', 'indexer', 'ewma', 'canary'],
  },
  {
    id: 'runtime',
    order: 4,
    label: 'Rust Runtime',
    shortLabel: 'L4 · Rust Runtime',
    projectId: 'helios-runtime',
    engineLabel: 'Cargo Docs · Rust',
    summary: 'Lock-free SPSC/MPSC ring buffers and io_uring durable WAL segments.',
    upstreamLayerId: 'control',
    downstreamLayerId: null,
    primaryDiagramId: 'diag-helios-wal',
    primaryBlueprintNodeId: 'bp-ring',
    keywords: ['helios', 'runtime', 'ringbuffer', 'wal', 'io_uring', 'zero-copy'],
  },
] as const;

const LAYER_MAP = new Map<ArchitectureLayerId, ArchitectureLayerMeta>(
  ARCHITECTURE_LAYERS.map((layer) => [layer.id, layer])
);

export function getArchitectureLayerMeta(
  layerId: ArchitectureLayerId
): ArchitectureLayerMeta {
  return LAYER_MAP.get(layerId) ?? ARCHITECTURE_LAYERS[0];
}

/**
 * Returns all architecture layers referenced by a DiagramItem (via projectId, tags, or Mermaid code).
 */
export function detectDiagramRelatedLayers(
  diagram: DiagramItem
): ArchitectureLayerId[] {
  const haystack = [
    diagram.title,
    diagram.description,
    diagram.projectId,
    ...(diagram.tags ?? []),
    diagram.mermaidCode,
  ]
    .join(' ')
    .toLowerCase();

  const matched: ArchitectureLayerId[] = [];
  for (const layer of ARCHITECTURE_LAYERS) {
    if (
      diagram.projectId === layer.projectId ||
      layer.keywords.some((kw) => haystack.includes(kw))
    ) {
      matched.push(layer.id);
    }
  }

  return matched;
}

/**
 * Determines the canonical breadcrumb scope for a Mermaid diagram:
 * - `'system'` if it is the end-to-end multi-repo topology diagram spanning all 4 layers
 * - Otherwise the primary `ArchitectureLayerId` owning the diagram
 */
export function inferDiagramPrimaryLayer(
  diagram: DiagramItem | null
): BreadcrumbScopeId {
  if (!diagram) return 'system';
  if (diagram.id === 'diag-system-arch') return 'system';

  const byProject = ARCHITECTURE_LAYERS.find(
    (layer) => layer.projectId === diagram.projectId
  );
  if (byProject) return byProject.id;

  const related = detectDiagramRelatedLayers(diagram);
  if (related.length === ARCHITECTURE_LAYERS.length) return 'system';
  return related[0] ?? 'control';
}

/**
 * Returns diagrams relevant to a given layer, sorted with directly owned diagrams first
 * followed by cross-layer diagrams that include components from this layer.
 */
export function getDiagramsForLayer(
  diagrams: DiagramItem[],
  scope: BreadcrumbScopeId
): DiagramItem[] {
  if (scope === 'system') {
    return [...diagrams].sort((a, b) => {
      if (a.id === 'diag-system-arch') return -1;
      if (b.id === 'diag-system-arch') return 1;
      return 0;
    });
  }

  const meta = getArchitectureLayerMeta(scope);
  const owned: DiagramItem[] = [];
  const crossCutting: DiagramItem[] = [];

  for (const diag of diagrams) {
    const primary = inferDiagramPrimaryLayer(diag);
    if (primary === scope) {
      owned.push(diag);
    } else if (detectDiagramRelatedLayers(diag).includes(scope)) {
      crossCutting.push(diag);
    }
  }

  owned.sort((a, b) => {
    if (a.id === meta.primaryDiagramId) return -1;
    if (b.id === meta.primaryDiagramId) return 1;
    return 0;
  });

  return [...owned, ...crossCutting];
}

/**
 * Resolves the best target diagram when jumping to an architecture layer in Mermaid Studio.
 */
export function resolveTargetDiagramForScope(
  diagrams: DiagramItem[],
  scope: BreadcrumbScopeId
): DiagramItem | null {
  if (diagrams.length === 0) return null;
  if (scope === 'system') {
    return (
      diagrams.find((d) => d.id === 'diag-system-arch') ?? diagrams[0] ?? null
    );
  }

  const meta = getArchitectureLayerMeta(scope);
  const exactPrimary = diagrams.find((d) => d.id === meta.primaryDiagramId);
  if (exactPrimary) return exactPrimary;

  const candidates = getDiagramsForLayer(diagrams, scope);
  return candidates[0] ?? diagrams[0] ?? null;
}

export interface RelatedLayerContext {
  scope: BreadcrumbScopeId;
  current: ArchitectureLayerMeta | null;
  upstream: ArchitectureLayerMeta | null;
  downstream: ArchitectureLayerMeta | null;
  connectedLayerIds: ArchitectureLayerId[];
}

/**
 * Resolves upstream, downstream, and directly connected neighbor layers for quick lateral jumping.
 */
export function resolveRelatedLayers(
  scope: BreadcrumbScopeId
): RelatedLayerContext {
  if (scope === 'system') {
    return {
      scope: 'system',
      current: null,
      upstream: null,
      downstream: null,
      connectedLayerIds: ARCHITECTURE_LAYERS.map((l) => l.id),
    };
  }

  const current = getArchitectureLayerMeta(scope);
  const upstream = current.upstreamLayerId
    ? getArchitectureLayerMeta(current.upstreamLayerId)
    : null;
  const downstream = current.downstreamLayerId
    ? getArchitectureLayerMeta(current.downstreamLayerId)
    : null;

  const connectedLayerIds: ArchitectureLayerId[] = [
    ...(upstream ? [upstream.id] : []),
    current.id,
    ...(downstream ? [downstream.id] : []),
  ];

  return {
    scope,
    current,
    upstream,
    downstream,
    connectedLayerIds,
  };
}

export interface LayerSummaryCount {
  layer: ArchitectureLayerMeta;
  diagramCount: number;
  nodeCount: number;
  relation: 'active' | 'upstream' | 'downstream' | 'related' | 'overview';
}

export function buildLayerSummaries<
  TNode extends { id: string; layer: ArchitectureLayerId }
>(
  diagrams: DiagramItem[],
  blueprintNodes: readonly TNode[],
  activeScope: BreadcrumbScopeId,
  diagramTouchedLayers?: ArchitectureLayerId[]
): LayerSummaryCount[] {
  const context = resolveRelatedLayers(activeScope);
  const touchedSet = new Set(diagramTouchedLayers ?? []);

  return ARCHITECTURE_LAYERS.map((layer) => {
    const diagramCount = getDiagramsForLayer(diagrams, layer.id).length;
    const nodeCount = blueprintNodes.filter((n) => n.layer === layer.id).length;

    let relation: LayerSummaryCount['relation'] = 'related';
    if (activeScope === 'system') {
      relation = 'overview';
    } else if (layer.id === activeScope) {
      relation = 'active';
    } else if (context.upstream?.id === layer.id) {
      relation = 'upstream';
    } else if (context.downstream?.id === layer.id) {
      relation = 'downstream';
    } else if (touchedSet.has(layer.id)) {
      relation = 'related';
    }

    return {
      layer,
      diagramCount,
      nodeCount,
      relation,
    };
  });
}
