import type { DocEngine, DocPage, ProjectRepo } from '../types/docs';
import { matchDiagramNodeToDoc } from './docUtils';

export interface ParsedMermaidNode {
  id: string;
  label: string;
  normalizedLabel: string;
}

export interface ParsedMermaidEdge {
  fromId: string;
  toId: string;
  label: string;
}

export interface ParsedMermaidGraph {
  kind: 'flowchart' | 'sequence' | 'other';
  nodes: ParsedMermaidNode[];
  edges: ParsedMermaidEdge[];
}

export interface TooltipConnection {
  peerLabel: string;
  edgeLabel: string;
}

export interface MermaidNodeTooltipInfo {
  id: string;
  label: string;
  role: string;
  summary: string;
  incoming: TooltipConnection[];
  outgoing: TooltipConnection[];
  matchedDoc?: {
    docId: string;
    title: string;
    projectId: string;
    projectName: string;
    engine: DocEngine;
    version: string;
    category: string;
  };
}

export interface TooltipPosition {
  x: number;
  y: number;
  placement: 'above' | 'below';
}

export function cleanMermaidLabel(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/\\n/g, ' · ')
    .replace(/["'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeLookupKey(text: string): string {
  return cleanMermaidLabel(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractNodeToken(segment: string): { id: string; label?: string } | null {
  const trimmed = segment.trim();
  if (!trimmed) return null;

  // Match patterns like ID["Label"], ID[Label], ID((Label)), ID{Label}, ID[(Label)], ID(Label)
  const shapedMatch = trimmed.match(
    /^([A-Za-z0-9_-]+)\s*(?:\[\(([\s\S]+?)\)\]|\(\(([\s\S]+?)\)\)|\[\[([\s\S]+?)\]\]|\[([\s\S]+?)\]|\(([\s\S]+?)\)|\{([\s\S]+?)\})$/
  );
  if (shapedMatch) {
    const id = shapedMatch[1];
    const rawLabel =
      shapedMatch[2] ??
      shapedMatch[3] ??
      shapedMatch[4] ??
      shapedMatch[5] ??
      shapedMatch[6] ??
      shapedMatch[7] ??
      id;
    return { id, label: cleanMermaidLabel(rawLabel) };
  }

  const bareMatch = trimmed.match(/^([A-Za-z0-9_-]+)$/);
  if (bareMatch) {
    return { id: bareMatch[1] };
  }

  return null;
}

/**
 * Parses Mermaid flowchart and sequence diagram syntax into nodes and directed edges
 * so interactive tooltips can display architectural connections without external parsers.
 */
export function parseMermaidGraph(code: string): ParsedMermaidGraph {
  const lines = code
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('%%'));

  const firstLine = lines[0]?.toLowerCase() ?? '';
  const isSequence = firstLine.startsWith('sequencediagram');
  const isFlowchart = firstLine.startsWith('flowchart') || firstLine.startsWith('graph');

  const nodeMap = new Map<string, ParsedMermaidNode>();
  const edges: ParsedMermaidEdge[] = [];

  const upsertNode = (id: string, label?: string) => {
    const existing = nodeMap.get(id);
    const cleaned = label ? cleanMermaidLabel(label) : existing?.label ?? id;
    nodeMap.set(id, {
      id,
      label: cleaned,
      normalizedLabel: normalizeLookupKey(cleaned),
    });
  };

  if (isSequence) {
    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i];
      const participantMatch = line.match(/^(?:participant|actor)\s+([A-Za-z0-9_-]+)(?:\s+as\s+(.+))?$/i);
      if (participantMatch) {
        upsertNode(participantMatch[1], participantMatch[2] ?? participantMatch[1]);
        continue;
      }

      const msgMatch = line.match(
        /^([A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*)\s*(?:-->>|->>|-->|->|--x|-x|--\)|-\))\s*[+-]?([A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*)\s*:\s*(.+)$/
      );
      if (msgMatch) {
        const [, fromId, toId, rawMsg] = msgMatch;
        upsertNode(fromId);
        upsertNode(toId);
        edges.push({
          fromId,
          toId,
          label: cleanMermaidLabel(rawMsg),
        });
      }
    }

    return {
      kind: 'sequence',
      nodes: Array.from(nodeMap.values()),
      edges,
    };
  }

  if (isFlowchart) {
    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (
        /^(?:subgraph|end|classDef|class|style|linkStyle|click|direction)\b/i.test(line)
      ) {
        continue;
      }

      // Match edge patterns:
      // 1. A -->|Label| B  or  A -.->|Label| B  or  A ==>|Label| B
      const pipeEdge = line.match(/^(.+?)\s*(?:-->|-\.->|==>|---)\s*\|([^|]+)\|\s*(.+)$/);
      if (pipeEdge) {
        const fromToken = extractNodeToken(pipeEdge[1]);
        const toToken = extractNodeToken(pipeEdge[3]);
        if (fromToken && toToken) {
          upsertNode(fromToken.id, fromToken.label);
          upsertNode(toToken.id, toToken.label);
          edges.push({
            fromId: fromToken.id,
            toId: toToken.id,
            label: cleanMermaidLabel(pipeEdge[2]),
          });
        }
        continue;
      }

      // 2. A -- Label --> B
      const textEdge = line.match(/^(.+?)\s*--\s+([^->]+?)\s*(?:-->|==>|-\.->)\s*(.+)$/);
      if (textEdge) {
        const fromToken = extractNodeToken(textEdge[1]);
        const toToken = extractNodeToken(textEdge[3]);
        if (fromToken && toToken) {
          upsertNode(fromToken.id, fromToken.label);
          upsertNode(toToken.id, toToken.label);
          edges.push({
            fromId: fromToken.id,
            toId: toToken.id,
            label: cleanMermaidLabel(textEdge[2]),
          });
        }
        continue;
      }

      // 3. Unlabeled edge: A --> B  or  A -.-> B  or  A ==> B
      const plainEdge = line.match(/^(.+?)\s*(?:-->|-\.->|==>|---)\s*(.+)$/);
      if (plainEdge) {
        const fromToken = extractNodeToken(plainEdge[1]);
        const toToken = extractNodeToken(plainEdge[2]);
        if (fromToken && toToken) {
          upsertNode(fromToken.id, fromToken.label);
          upsertNode(toToken.id, toToken.label);
          edges.push({
            fromId: fromToken.id,
            toId: toToken.id,
            label: 'Connected flow',
          });
        }
        continue;
      }

      // 4. Standalone node declaration
      const standalone = extractNodeToken(line);
      if (standalone && standalone.label) {
        upsertNode(standalone.id, standalone.label);
      }
    }

    return {
      kind: 'flowchart',
      nodes: Array.from(nodeMap.values()),
      edges,
    };
  }

  return {
    kind: 'other',
    nodes: [],
    edges: [],
  };
}

export function classifyArchitectureRole(label: string): string {
  const lower = label.toLowerCase();
  if (/gateway|edge|ingress|proxy|aegis|envoy|router/.test(lower)) return 'Edge & Gateway';
  if (/control|plane|orchestrat|ewma|quorum|scheduler|policy/.test(lower)) return 'Control Plane';
  if (/rust|storage|wal|io_uring|shard|slab|engine|hyperion|memory|cache/.test(lower)) {
    return 'Storage & Runtime';
  }
  if (/sdk|python|client|cli|consumer|app|browser|mobile/.test(lower)) return 'Client & SDK';
  if (/metric|telemetry|trace|histogram|otel|observability|log/.test(lower)) {
    return 'Telemetry & Observability';
  }
  if (/api|openapi|graphql|rest|rpc|webhook|schema/.test(lower)) return 'API Surface';
  if (/build|ci|deploy|git|release|pipeline|index/.test(lower)) return 'Build & Release';
  return 'Architecture Component';
}

function buildFallbackSummary(label: string, role: string, incomingCount: number, outgoingCount: number): string {
  const flowParts: string[] = [];
  if (incomingCount > 0) flowParts.push(`${incomingCount} inbound`);
  if (outgoingCount > 0) flowParts.push(`${outgoingCount} outbound`);
  const flowSummary =
    flowParts.length > 0
      ? `Participates in ${flowParts.join(' and ')} architectural data ${
          incomingCount + outgoingCount === 1 ? 'flow' : 'flows'
        }.`
      : 'Standalone architectural component in this topology.';
  return `${role} component (${label}). ${flowSummary}`;
}

/**
 * Resolves rich hover-tooltip metadata for a Mermaid node label by combining
 * parsed diagram topology with matched documentation pages and repositories.
 */
export function resolveMermaidNodeTooltip(
  rawNodeLabel: string,
  mermaidCode: string,
  docPages: DocPage[] = [],
  projects: ProjectRepo[] = []
): MermaidNodeTooltipInfo {
  const cleaned = cleanMermaidLabel(rawNodeLabel);
  const lookup = normalizeLookupKey(cleaned);
  const graph = parseMermaidGraph(mermaidCode);

  // Locate best matching node in parsed graph
  const matchedNode =
    graph.nodes.find((n) => n.normalizedLabel === lookup || n.id.toLowerCase() === lookup) ??
    graph.nodes.find(
      (n) =>
        (lookup.length >= 3 && n.normalizedLabel.includes(lookup)) ||
        (n.normalizedLabel.length >= 3 && lookup.includes(n.normalizedLabel))
    );

  const labelById = new Map(graph.nodes.map((n) => [n.id, n.label]));

  const incoming: TooltipConnection[] = [];
  const outgoing: TooltipConnection[] = [];

  if (matchedNode) {
    for (const edge of graph.edges) {
      if (edge.toId === matchedNode.id) {
        incoming.push({
          peerLabel: labelById.get(edge.fromId) ?? edge.fromId,
          edgeLabel: edge.label,
        });
      }
      if (edge.fromId === matchedNode.id) {
        outgoing.push({
          peerLabel: labelById.get(edge.toId) ?? edge.toId,
          edgeLabel: edge.label,
        });
      }
    }
  }

  const displayLabel = matchedNode?.label ?? cleaned;
  const role = classifyArchitectureRole(displayLabel);

  const matchedDocPage = docPages.length > 0 ? matchDiagramNodeToDoc(displayLabel, docPages) : null;
  let matchedDoc: MermaidNodeTooltipInfo['matchedDoc'];
  let summary = buildFallbackSummary(displayLabel, role, incoming.length, outgoing.length);

  if (matchedDocPage) {
    const project = projects.find((p) => p.id === matchedDocPage.projectId);
    const version =
      project?.latestVersion ?? Object.keys(matchedDocPage.snapshots)[0] ?? 'latest';
    const snapshot =
      matchedDocPage.snapshots[version] ?? Object.values(matchedDocPage.snapshots)[0];
    if (snapshot?.summary) {
      summary = snapshot.summary;
    }
    matchedDoc = {
      docId: matchedDocPage.id,
      title: matchedDocPage.title,
      projectId: matchedDocPage.projectId,
      projectName: project?.name ?? matchedDocPage.projectId,
      engine: matchedDocPage.engine,
      version,
      category: matchedDocPage.category,
    };
  }

  return {
    id: matchedNode?.id ?? lookup.replace(/\s+/g, '-'),
    label: displayLabel,
    role,
    summary,
    incoming,
    outgoing,
    matchedDoc,
  };
}

/**
 * Computes clamped floating tooltip coordinates inside a diagram viewport container
 * so tooltips never overflow or get clipped near container edges.
 */
export function clampTooltipPosition(
  anchorX: number,
  anchorY: number,
  containerWidth: number,
  containerHeight: number,
  tooltipWidth = 300,
  tooltipHeight = 190,
  padding = 14
): TooltipPosition {
  const maxX = Math.max(padding, containerWidth - tooltipWidth - padding);
  const centeredX = anchorX - tooltipWidth / 2;
  const x = Math.round(Math.min(maxX, Math.max(padding, centeredX)));

  const spaceAbove = anchorY - padding;
  const preferAbove = spaceAbove >= tooltipHeight + 16;

  if (preferAbove) {
    const y = Math.round(Math.max(padding, anchorY - tooltipHeight - 16));
    return { x, y, placement: 'above' };
  }

  const maxY = Math.max(padding, containerHeight - tooltipHeight - padding);
  const y = Math.round(Math.min(maxY, Math.max(padding, anchorY + 18)));
  return { x, y, placement: 'below' };
}
