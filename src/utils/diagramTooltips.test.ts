import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_DOC_PAGES, INITIAL_PROJECTS } from '../data/portalData';
import {
  clampTooltipPosition,
  classifyArchitectureRole,
  parseMermaidGraph,
  resolveMermaidNodeTooltip,
} from './diagramTooltips';

const SAMPLE_FLOWCHART = `flowchart LR
  SDK["Atlas Python SDK"] -->|gRPC Stream| GW["Aegis Edge Gateway"]
  GW -->|EWMA Telemetry| CP["Control Plane"]
  GW -.->|io_uring WAL| ST[("Hyperion Rust Storage")]
  CP -->|Route Policy| GW`;

const SAMPLE_SEQUENCE = `sequenceDiagram
  participant Client as Atlas Python SDK
  participant Edge as Aegis Gateway
  participant Store as Hyperion Storage
  Client->>Edge: POST /v2/routes/evaluate
  Edge->>Store: Append WAL batch
  Store-->>Edge: Commit LSN 4092
  Edge-->>Client: 200 OK`;

test('parseMermaidGraph extracts flowchart nodes and labeled edges accurately', () => {
  const graph = parseMermaidGraph(SAMPLE_FLOWCHART);
  assert.equal(graph.kind, 'flowchart');
  assert.equal(graph.nodes.length, 4);
  assert.equal(graph.edges.length, 4);

  const gw = graph.nodes.find((n) => n.id === 'GW');
  assert.ok(gw);
  assert.equal(gw.label, 'Aegis Edge Gateway');

  const walEdge = graph.edges.find((e) => e.toId === 'ST');
  assert.ok(walEdge);
  assert.equal(walEdge.label, 'io_uring WAL');
});

test('parseMermaidGraph extracts sequenceDiagram participants and messages', () => {
  const graph = parseMermaidGraph(SAMPLE_SEQUENCE);
  assert.equal(graph.kind, 'sequence');
  assert.equal(graph.nodes.length, 3);
  assert.equal(graph.edges.length, 4);
  assert.equal(graph.nodes[0].label, 'Atlas Python SDK');
  assert.equal(graph.edges[1].label, 'Append WAL batch');
});

test('resolveMermaidNodeTooltip links diagram nodes to connections and matching documentation', () => {
  const info = resolveMermaidNodeTooltip(
    'Aegis Edge Gateway',
    SAMPLE_FLOWCHART,
    INITIAL_DOC_PAGES,
    INITIAL_PROJECTS
  );

  assert.equal(info.id, 'GW');
  assert.equal(info.label, 'Aegis Edge Gateway');
  assert.equal(info.role, 'Edge & Gateway');
  assert.equal(info.incoming.length, 2);
  assert.equal(info.outgoing.length, 2);
  assert.ok(info.outgoing.some((c) => c.edgeLabel === 'io_uring WAL'));
  assert.ok(info.matchedDoc, 'Expected matching documentation page for Gateway');
  assert.equal(info.matchedDoc?.projectId, 'nexus-gateway');
});

test('classifyArchitectureRole categorizes common architectural nodes', () => {
  assert.equal(classifyArchitectureRole('Aegis Ingress Proxy'), 'Edge & Gateway');
  assert.equal(classifyArchitectureRole('Hyperion WAL Shard'), 'Storage & Runtime');
  assert.equal(classifyArchitectureRole('Atlas Python Client SDK'), 'Client & SDK');
  assert.equal(classifyArchitectureRole('OpenTelemetry Metrics Sink'), 'Telemetry & Observability');
});

test('clampTooltipPosition keeps tooltip inside container bounds near all edges', () => {
  // Near top-left corner should flip below and clamp x to padding
  const topLeft = clampTooltipPosition(20, 25, 900, 500, 300, 180, 14);
  assert.equal(topLeft.x, 14);
  assert.equal(topLeft.placement, 'below');
  assert.ok(topLeft.y >= 14);

  // Near bottom-right corner should place above and clamp x inside right edge
  const bottomRight = clampTooltipPosition(880, 460, 900, 500, 300, 180, 14);
  assert.equal(bottomRight.x, 900 - 300 - 14);
  assert.equal(bottomRight.placement, 'above');
  assert.ok(bottomRight.y + 180 <= 500);
});
