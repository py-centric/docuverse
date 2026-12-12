import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_DIAGRAMS, INITIAL_PROJECTS } from '../data/portalData';
import {
  extractDiagramProjects,
  extractDiagramProtocols,
  extractDiagramTags,
  extractDiagramTiers,
  filterAndSortDiagrams,
  getDiagramTierLabel,
  togglePinnedDiagram,
} from './diagramLibraryUtils';

test('togglePinnedDiagram pins diagrams to front and unpins cleanly', () => {
  let pinned: string[] = [];
  pinned = togglePinnedDiagram(pinned, 'diag-doc-pipeline');
  assert.deepEqual(pinned, ['diag-doc-pipeline']);

  pinned = togglePinnedDiagram(pinned, 'diag-helios-wal');
  assert.deepEqual(pinned, ['diag-helios-wal', 'diag-doc-pipeline']);

  pinned = togglePinnedDiagram(pinned, 'diag-doc-pipeline');
  assert.deepEqual(pinned, ['diag-helios-wal']);
});

test('extractDiagramTags returns deduplicated component tags sorted by count then name', () => {
  const tags = extractDiagramTags(INITIAL_DIAGRAMS);
  assert.ok(tags.length >= 6);
  const aether = tags.find((t) => t.tag === 'Aether Core');
  const nexus = tags.find((t) => t.tag === 'Nexus Gateway');
  assert.equal(aether?.count, 3);
  assert.equal(nexus?.count, 3);
  assert.ok(tags[0].count >= tags[tags.length - 1].count);
});

test('extractDiagramTiers, extractDiagramProjects, and extractDiagramProtocols summarize diagram facets accurately', () => {
  const tiers = extractDiagramTiers(INITIAL_DIAGRAMS);
  assert.equal(tiers.length, 4);
  assert.ok(tiers.every((t) => t.count > 0));
  assert.equal(getDiagramTierLabel(INITIAL_DIAGRAMS[0]), 'System-Wide');
  assert.equal(
    getDiagramTierLabel(INITIAL_DIAGRAMS.find((d) => d.id === 'diag-helios-wal')!),
    'Rust Runtime'
  );

  const projects = extractDiagramProjects(INITIAL_DIAGRAMS, INITIAL_PROJECTS);
  const aetherProj = projects.find((p) => p.id === 'aether-core');
  assert.equal(aetherProj?.name, 'Aether Core');
  assert.equal(aetherProj?.count, 2);

  const protocols = extractDiagramProtocols(INITIAL_DIAGRAMS);
  const http2 = protocols.find((p) => p.protocol === 'HTTP/2');
  const iouring = protocols.find((p) => p.protocol === 'io_uring');
  assert.ok(http2 && http2.count >= 3);
  assert.equal(iouring?.count, 2);
});

test('filterAndSortDiagrams promotes pinned diagrams to top and filters by tier, project, protocol, keyword, tags, and pinnedOnly', () => {
  // Pinning last diagram promotes it to index 0
  const pinnedIds = ['diag-pypulse-backpressure', 'diag-doc-pipeline'];
  const sorted = filterAndSortDiagrams(INITIAL_DIAGRAMS, { pinnedIds });
  assert.equal(sorted[0].id, 'diag-pypulse-backpressure');
  assert.equal(sorted[1].id, 'diag-doc-pipeline');
  assert.equal(sorted.length, INITIAL_DIAGRAMS.length);

  // Tier filter isolates diagrams referencing Rust Runtime layer
  const runtimeTier = filterAndSortDiagrams(INITIAL_DIAGRAMS, { tier: 'runtime' });
  assert.ok(runtimeTier.some((d) => d.id === 'diag-helios-wal'));
  assert.ok(!runtimeTier.some((d) => d.id === 'diag-pypulse-backpressure'));

  // Project filter narrows to owning repository
  const aetherOnly = filterAndSortDiagrams(INITIAL_DIAGRAMS, { projectId: 'aether-core' });
  assert.deepEqual(
    aetherOnly.map((d) => d.id).sort(),
    ['diag-doc-pipeline', 'diag-system-arch']
  );

  // Protocol filter narrows cleanly (e.g. io_uring or Ed25519)
  const ioUring = filterAndSortDiagrams(INITIAL_DIAGRAMS, { protocol: 'io_uring' });
  assert.deepEqual(
    ioUring.map((d) => d.id).sort(),
    ['diag-helios-wal', 'diag-system-arch']
  );

  const ed25519 = filterAndSortDiagrams(INITIAL_DIAGRAMS, { protocol: 'Ed25519' });
  assert.deepEqual(ed25519.map((d) => d.id), ['diag-pypulse-backpressure']);

  // Keyword matches Mermaid node internals and descriptions
  const walMatches = filterAndSortDiagrams(INITIAL_DIAGRAMS, { query: 'io_uring' });
  assert.ok(walMatches.some((d) => d.id === 'diag-helios-wal'));
  assert.ok(walMatches.every((d) => !d.id.includes('failover')));

  // Component tag filtering narrows accurately with multi-tag AND semantics
  const gatewayAndPyPulse = filterAndSortDiagrams(INITIAL_DIAGRAMS, {
    selectedTags: ['Nexus Gateway', 'PyPulse SDK'],
  });
  assert.deepEqual(
    gatewayAndPyPulse.map((d) => d.id).sort(),
    ['diag-pypulse-backpressure', 'diag-system-arch']
  );

  // Pinned-only filter returns only bookmarked diagrams
  const onlyPinned = filterAndSortDiagrams(INITIAL_DIAGRAMS, {
    pinnedIds,
    pinnedOnly: true,
  });
  assert.deepEqual(
    onlyPinned.map((d) => d.id),
    ['diag-pypulse-backpressure', 'diag-doc-pipeline']
  );

  // Non-matching combined filter returns empty list
  const empty = filterAndSortDiagrams(INITIAL_DIAGRAMS, {
    projectId: 'helios-runtime',
    protocol: 'Ed25519',
  });
  assert.equal(empty.length, 0);
});

