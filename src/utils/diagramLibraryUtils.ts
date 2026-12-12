import type { DiagramItem, ProjectRepo } from '../types/docs';
import {
  ARCHITECTURE_LAYERS,
  detectDiagramRelatedLayers,
  inferDiagramPrimaryLayer,
  type ArchitectureLayerId,
} from './diagramLayerBreadcrumbs';

export interface DiagramTagCount {
  tag: string;
  count: number;
}

export interface DiagramTierCount {
  id: ArchitectureLayerId;
  label: string;
  shortLabel: string;
  count: number;
}

export interface DiagramProjectCount {
  id: string;
  name: string;
  count: number;
}

export interface DiagramProtocolCount {
  protocol: string;
  count: number;
}

export interface DiagramFilterOptions {
  query?: string;
  kind?: 'all' | DiagramItem['kind'];
  tier?: 'all' | ArchitectureLayerId;
  projectId?: 'all' | string;
  protocol?: 'all' | string;
  selectedTags?: string[];
  pinnedIds?: string[];
  pinnedOnly?: boolean;
}

export const DIAGRAM_PROTOCOL_DEFINITIONS: readonly {
  protocol: string;
  patterns: readonly string[];
}[] = [
  { protocol: 'HTTP/2', patterns: ['http/2', 'http 200', 'http 429', 'post /v1'] },
  { protocol: 'io_uring', patterns: ['io_uring'] },
  { protocol: 'Zero-Copy', patterns: ['zero-copy', 'zero copy'] },
  { protocol: 'EWMA', patterns: ['ewma'] },
  { protocol: 'OpenAPI 3.1', patterns: ['openapi'] },
  { protocol: 'Ed25519', patterns: ['ed25519'] },
  { protocol: 'Canary Gate', patterns: ['canary'] },
] as const;

/**
 * Toggles a diagram's pinned/bookmarked status.
 * Newly pinned diagrams are promoted to the front of the pinned list.
 */
export function togglePinnedDiagram(pinnedIds: string[], diagramId: string): string[] {
  if (!diagramId) return pinnedIds;
  if (pinnedIds.includes(diagramId)) {
    return pinnedIds.filter((id) => id !== diagramId);
  }
  return [diagramId, ...pinnedIds];
}

/**
 * Detects architecture & transport protocols referenced in a diagram's tags, copy, or Mermaid code.
 */
export function detectDiagramProtocols(diagram: DiagramItem): string[] {
  const haystack = [
    diagram.title,
    diagram.description,
    ...(diagram.tags ?? []),
    diagram.mermaidCode,
  ]
    .join(' ')
    .toLowerCase();

  return DIAGRAM_PROTOCOL_DEFINITIONS.filter((def) =>
    def.patterns.some((pattern) => haystack.includes(pattern))
  ).map((def) => def.protocol);
}

/**
 * Returns the concise human-readable tier label for a diagram card.
 */
export function getDiagramTierLabel(diagram: DiagramItem): string {
  const primary = inferDiagramPrimaryLayer(diagram);
  if (primary === 'system') return 'System-Wide';
  return ARCHITECTURE_LAYERS.find((l) => l.id === primary)?.label ?? 'Control Plane';
}

/**
 * Extracts all unique component tags across diagrams, sorted by frequency then alphabetically.
 */
export function extractDiagramTags(diagrams: DiagramItem[]): DiagramTagCount[] {
  const counts = new Map<string, number>();

  for (const item of diagrams) {
    const uniquePerDiagram = new Set(
      (item.tags ?? []).map((t) => t.trim()).filter(Boolean)
    );
    for (const tag of uniquePerDiagram) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Extracts architecture tiers with counts of matching diagrams.
 */
export function extractDiagramTiers(diagrams: DiagramItem[]): DiagramTierCount[] {
  return ARCHITECTURE_LAYERS.map((layer) => ({
    id: layer.id,
    label: layer.label,
    shortLabel: layer.shortLabel,
    count: diagrams.filter((item) => detectDiagramRelatedLayers(item).includes(layer.id))
      .length,
  }));
}

/**
 * Extracts repository projects represented across diagrams, sorted by count then name.
 */
export function extractDiagramProjects(
  diagrams: DiagramItem[],
  projects: ProjectRepo[]
): DiagramProjectCount[] {
  const nameMap = new Map(projects.map((p) => [p.id, p.name]));
  const counts = new Map<string, number>();

  for (const item of diagrams) {
    counts.set(item.projectId, (counts.get(item.projectId) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([id, count]) => ({
      id,
      name: nameMap.get(id) ?? id,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Extracts transport/architecture protocols across diagrams, sorted by frequency then name.
 */
export function extractDiagramProtocols(
  diagrams: DiagramItem[]
): DiagramProtocolCount[] {
  const counts = new Map<string, number>();

  for (const item of diagrams) {
    for (const proto of detectDiagramProtocols(item)) {
      counts.set(proto, (counts.get(proto) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([protocol, count]) => ({ protocol, count }))
    .sort((a, b) => b.count - a.count || a.protocol.localeCompare(b.protocol));
}

/**
 * Filters diagrams by kind, architecture tier, project, protocol, pinned-only toggle,
 * component tags, and keyword search, then sorts pinned diagrams to the top in pin order.
 */
export function filterAndSortDiagrams(
  diagrams: DiagramItem[],
  options: DiagramFilterOptions = {}
): DiagramItem[] {
  const kind = options.kind ?? 'all';
  const tier = options.tier ?? 'all';
  const projectId = options.projectId ?? 'all';
  const protocol = options.protocol ?? 'all';
  const query = (options.query ?? '').trim().toLowerCase();
  const selectedTags = (options.selectedTags ?? []).map((t) => t.toLowerCase());
  const pinnedIds = options.pinnedIds ?? [];
  const pinnedRank = new Map(pinnedIds.map((id, idx) => [id, idx]));
  const pinnedOnly = Boolean(options.pinnedOnly);

  const matched = diagrams.filter((item) => {
    if (kind !== 'all' && item.kind !== kind) {
      return false;
    }

    if (projectId !== 'all' && item.projectId !== projectId) {
      return false;
    }

    if (tier !== 'all' && !detectDiagramRelatedLayers(item).includes(tier)) {
      return false;
    }

    if (
      protocol !== 'all' &&
      !detectDiagramProtocols(item).some(
        (p) => p.toLowerCase() === protocol.toLowerCase()
      )
    ) {
      return false;
    }

    if (pinnedOnly && !pinnedRank.has(item.id)) {
      return false;
    }

    if (selectedTags.length > 0) {
      const itemTags = new Set((item.tags ?? []).map((t) => t.toLowerCase()));
      for (const reqTag of selectedTags) {
        if (!itemTags.has(reqTag)) {
          return false;
        }
      }
    }

    if (query) {
      const haystack = [
        item.title,
        item.description,
        item.kind,
        item.version,
        item.projectId,
        ...(item.tags ?? []),
        ...detectDiagramProtocols(item),
        item.mermaidCode,
      ]
        .join(' ')
        .toLowerCase();

      const terms = query.split(/\s+/).filter(Boolean);
      for (const term of terms) {
        if (!haystack.includes(term)) {
          return false;
        }
      }
    }

    return true;
  });

  // Stable sort: pinned diagrams first (ordered by pinnedIds), then original order
  return matched
    .map((item, originalIndex) => ({ item, originalIndex }))
    .sort((a, b) => {
      const rankA = pinnedRank.get(a.item.id);
      const rankB = pinnedRank.get(b.item.id);
      const aPinned = rankA !== undefined;
      const bPinned = rankB !== undefined;

      if (aPinned && bPinned) return rankA - rankB;
      if (aPinned) return -1;
      if (bPinned) return 1;
      return a.originalIndex - b.originalIndex;
    })
    .map((entry) => entry.item);
}

