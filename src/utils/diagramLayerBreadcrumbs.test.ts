import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_DIAGRAMS } from '../data/portalData';
import {
  ARCHITECTURE_LAYERS,
  buildLayerSummaries,
  detectDiagramRelatedLayers,
  getDiagramsForLayer,
  inferDiagramPrimaryLayer,
  resolveRelatedLayers,
  resolveTargetDiagramForScope,
} from './diagramLayerBreadcrumbs';

const SAMPLE_NODES = [
  { id: 'bp-pypulse', layer: 'client' as const },
  { id: 'bp-nexus', layer: 'edge' as const },
  { id: 'bp-aether', layer: 'control' as const },
  { id: 'bp-indexer', layer: 'control' as const },
  { id: 'bp-ring', layer: 'runtime' as const },
  { id: 'bp-wal', layer: 'runtime' as const },
];

test('ARCHITECTURE_LAYERS defines end-to-end 4-layer pipeline chain with upstream and downstream links', () => {
  assert.deepEqual(
    ARCHITECTURE_LAYERS.map((l) => l.id),
    ['client', 'edge', 'control', 'runtime']
  );
  assert.equal(ARCHITECTURE_LAYERS[0].upstreamLayerId, null);
  assert.equal(ARCHITECTURE_LAYERS[0].downstreamLayerId, 'edge');
  assert.equal(ARCHITECTURE_LAYERS[1].upstreamLayerId, 'client');
  assert.equal(ARCHITECTURE_LAYERS[1].downstreamLayerId, 'control');
  assert.equal(ARCHITECTURE_LAYERS[2].upstreamLayerId, 'edge');
  assert.equal(ARCHITECTURE_LAYERS[2].downstreamLayerId, 'runtime');
  assert.equal(ARCHITECTURE_LAYERS[3].upstreamLayerId, 'control');
  assert.equal(ARCHITECTURE_LAYERS[3].downstreamLayerId, null);
});

test('inferDiagramPrimaryLayer classifies root system overview and layer-specific diagrams accurately', () => {
  const byId = new Map(INITIAL_DIAGRAMS.map((d) => [d.id, d]));

  assert.equal(inferDiagramPrimaryLayer(byId.get('diag-system-arch')!), 'system');
  assert.equal(inferDiagramPrimaryLayer(byId.get('diag-pypulse-backpressure')!), 'client');
  assert.equal(inferDiagramPrimaryLayer(byId.get('diag-failover-seq')!), 'edge');
  assert.equal(inferDiagramPrimaryLayer(byId.get('diag-doc-pipeline')!), 'control');
  assert.equal(inferDiagramPrimaryLayer(byId.get('diag-helios-wal')!), 'runtime');
});

test('detectDiagramRelatedLayers detects cross-layer participation from tags and Mermaid source', () => {
  const byId = new Map(INITIAL_DIAGRAMS.map((d) => [d.id, d]));
  const backpressure = byId.get('diag-pypulse-backpressure')!;
  const related = detectDiagramRelatedLayers(backpressure);

  assert.ok(related.includes('client'));
  assert.ok(related.includes('edge'));
});

test('resolveTargetDiagramForScope jumps to primary diagram for each architecture layer and system root', () => {
  assert.equal(
    resolveTargetDiagramForScope(INITIAL_DIAGRAMS, 'system')?.id,
    'diag-system-arch'
  );
  assert.equal(
    resolveTargetDiagramForScope(INITIAL_DIAGRAMS, 'client')?.id,
    'diag-pypulse-backpressure'
  );
  assert.equal(
    resolveTargetDiagramForScope(INITIAL_DIAGRAMS, 'edge')?.id,
    'diag-failover-seq'
  );
  assert.equal(
    resolveTargetDiagramForScope(INITIAL_DIAGRAMS, 'control')?.id,
    'diag-doc-pipeline'
  );
  assert.equal(
    resolveTargetDiagramForScope(INITIAL_DIAGRAMS, 'runtime')?.id,
    'diag-helios-wal'
  );
});

test('getDiagramsForLayer orders directly owned layer diagrams ahead of cross-cutting diagrams', () => {
  const runtimeDiagrams = getDiagramsForLayer(INITIAL_DIAGRAMS, 'runtime');
  assert.ok(runtimeDiagrams.length >= 2);
  assert.equal(runtimeDiagrams[0].id, 'diag-helios-wal');
  assert.ok(runtimeDiagrams.some((d) => d.id === 'diag-system-arch'));
});

test('resolveRelatedLayers and buildLayerSummaries label upstream, active, and downstream layers accurately', () => {
  const rel = resolveRelatedLayers('edge');
  assert.equal(rel.upstream?.id, 'client');
  assert.equal(rel.current?.id, 'edge');
  assert.equal(rel.downstream?.id, 'control');
  assert.deepEqual(rel.connectedLayerIds, ['client', 'edge', 'control']);

  const summaries = buildLayerSummaries(INITIAL_DIAGRAMS, SAMPLE_NODES, 'edge');
  const relationMap = Object.fromEntries(summaries.map((s) => [s.layer.id, s.relation]));
  assert.equal(relationMap.client, 'upstream');
  assert.equal(relationMap.edge, 'active');
  assert.equal(relationMap.control, 'downstream');
  assert.equal(relationMap.runtime, 'related');
});
