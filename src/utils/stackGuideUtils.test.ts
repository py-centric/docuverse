import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STACK_EDGES,
  STACK_NODES,
  STACK_USE_CASES,
  filterStackNodes,
  getConnectedStackContext,
  recommendStackPath,
} from './stackGuideUtils';

test('filterStackNodes filters by category, repository, and free-text query', () => {
  const languages = filterStackNodes(STACK_NODES, { category: 'language' });
  assert.equal(languages.length, 4);
  assert.ok(languages.every((n) => n.category === 'language'));

  const rustMatches = filterStackNodes(STACK_NODES, { query: 'io_uring' });
  assert.equal(rustMatches.length, 1);
  assert.equal(rustMatches[0].id, 'fw-tokio');

  const heliosOnly = filterStackNodes(STACK_NODES, { projectId: 'helios-runtime' });
  assert.ok(heliosOnly.length >= 3);
  assert.ok(heliosOnly.every((n) => n.linkedProjectId === 'helios-runtime'));

  const noMatches = filterStackNodes(STACK_NODES, { query: 'nonexistent-xyz-runtime' });
  assert.equal(noMatches.length, 0);
});

test('getConnectedStackContext traces upstream and downstream neighbors accurately', () => {
  const ctx = getConnectedStackContext('fw-tokio', STACK_NODES, STACK_EDGES);
  assert.equal(ctx.node?.id, 'fw-tokio');
  assert.deepEqual(
    ctx.upstreamNodes.map((n) => n.id),
    ['lang-rust']
  );
  assert.deepEqual(
    ctx.downstreamNodes.map((n) => n.id).sort(),
    ['proto-ffi', 'proto-protobuf']
  );
  assert.equal(ctx.connectedEdgeIds.size, 3);
  assert.ok(ctx.connectedNodeIds.has('fw-tokio'));
  assert.ok(ctx.connectedNodeIds.has('lang-rust'));

  const unknown = getConnectedStackContext('does-not-exist', STACK_NODES, STACK_EDGES);
  assert.equal(unknown.node, null);
  assert.equal(unknown.connectedNodeIds.size, 0);
});

test('recommendStackPath resolves every use case into a complete 4-stage connected chain', () => {
  for (const useCase of STACK_USE_CASES) {
    const path = recommendStackPath(useCase.id, STACK_NODES, STACK_EDGES, STACK_USE_CASES);
    assert.ok(path, `Expected path for ${useCase.id}`);
    assert.equal(path.orderedNodes.length, 4);
    assert.equal(path.edgeIds.size, 3, `Expected 3 connecting edges for ${useCase.id}`);
    assert.deepEqual(
      path.orderedNodes.map((n) => n.category),
      ['language', 'framework', 'protocol', 'docs-engine']
    );
  }
});
