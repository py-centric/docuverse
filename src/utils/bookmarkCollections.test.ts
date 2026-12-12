import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCollectionCounts,
  createBookmarkCollection,
  createInitialBookmarkStore,
  deleteBookmarkCollection,
  filterSavedBookmarks,
  getItemCollectionIds,
  isItemBookmarked,
  loadBookmarkStore,
  quickToggleBookmark,
  renameBookmarkCollection,
  toggleBookmarkInCollection,
} from './bookmarkCollections';

const SAMPLE_DOC = {
  kind: 'doc' as const,
  targetId: 'aether-mesh-routing',
  projectId: 'aether-core',
  projectName: 'Aether Core',
  version: 'v1.2.0',
  title: 'Mesh Routing & Adaptive Failover',
  subtitle: 'Aether Core · Zensical · v1.2.0',
};

const SAMPLE_API = {
  kind: 'api' as const,
  targetId: 'ep-ingest-telemetry',
  projectId: 'nexus-gateway',
  projectName: 'Nexus Gateway',
  version: 'v1.2.0',
  title: 'POST /v1/telemetry/ingest',
  subtitle: 'Nexus Gateway · OpenAPI 3.1',
};

const SAMPLE_DIAGRAM = {
  kind: 'diagram' as const,
  targetId: 'diag-helios-wal',
  projectId: 'helios-runtime',
  projectName: 'Helios Runtime',
  version: 'v1.4.0',
  title: 'Helios Zero-Copy RingBuffer & WAL Storage',
  subtitle: 'Helios Runtime · architecture · v1.4.0',
};

test('toggleBookmarkInCollection saves docs, API endpoints, and diagrams across one or multiple collections', () => {
  let state = createInitialBookmarkStore();
  assert.equal(isItemBookmarked(state, 'doc', SAMPLE_DOC.targetId), false);

  state = toggleBookmarkInCollection(state, SAMPLE_DOC, 'col-core-arch', '2026-12-11T10:00:00Z');
  assert.equal(isItemBookmarked(state, 'doc', SAMPLE_DOC.targetId), true);
  assert.deepEqual(getItemCollectionIds(state, 'doc', SAMPLE_DOC.targetId), ['col-core-arch']);

  // Also add to Incident Runbooks
  state = toggleBookmarkInCollection(state, SAMPLE_DOC, 'col-runbooks', '2026-12-11T10:01:00Z');
  assert.deepEqual(getItemCollectionIds(state, 'doc', SAMPLE_DOC.targetId), [
    'col-core-arch',
    'col-runbooks',
  ]);

  // Remove from Core Architecture; item still remains in Incident Runbooks
  state = toggleBookmarkInCollection(state, SAMPLE_DOC, 'col-core-arch');
  assert.equal(isItemBookmarked(state, 'doc', SAMPLE_DOC.targetId), true);
  assert.deepEqual(getItemCollectionIds(state, 'doc', SAMPLE_DOC.targetId), ['col-runbooks']);

  // Remove last collection; bookmark entry is pruned cleanly
  state = toggleBookmarkInCollection(state, SAMPLE_DOC, 'col-runbooks');
  assert.equal(isItemBookmarked(state, 'doc', SAMPLE_DOC.targetId), false);
  assert.equal(state.bookmarks.length, 0);
});

test('createBookmarkCollection, renameBookmarkCollection, and deleteBookmarkCollection enforce validation and prune orphans', () => {
  let state = createInitialBookmarkStore();

  // Empty name rejected
  const emptyRes = createBookmarkCollection(state, '   ');
  assert.equal(emptyRes.ok, false);
  assert.ok(emptyRes.error);

  // Valid custom collection creation
  const createdRes = createBookmarkCollection(state, 'Q4 Failover Audit', {
    colorTag: 'violet',
    nowIso: '2026-12-11T11:00:00Z',
  });
  assert.equal(createdRes.ok, true);
  assert.ok(createdRes.collection);
  state = createdRes.state;
  const customId = createdRes.collection!.id;

  // Duplicate name rejected case-insensitively
  const dupRes = createBookmarkCollection(state, 'q4 failover audit');
  assert.equal(dupRes.ok, false);

  // Save API exclusively in custom collection, and Diagram in both custom + Core Architecture
  state = toggleBookmarkInCollection(state, SAMPLE_API, customId, '2026-12-11T11:05:00Z');
  state = toggleBookmarkInCollection(state, SAMPLE_DIAGRAM, customId, '2026-12-11T11:06:00Z');
  state = toggleBookmarkInCollection(state, SAMPLE_DIAGRAM, 'col-core-arch', '2026-12-11T11:07:00Z');

  // Rename custom collection
  const renamed = renameBookmarkCollection(state, customId, 'Edge Incident Audit');
  assert.equal(renamed.ok, true);
  state = renamed.state;
  assert.equal(state.collections.find((c) => c.id === customId)?.name, 'Edge Incident Audit');

  // Delete custom collection: SAMPLE_API is pruned, SAMPLE_DIAGRAM survives in col-core-arch
  state = deleteBookmarkCollection(state, customId);
  assert.equal(isItemBookmarked(state, 'api', SAMPLE_API.targetId), false);
  assert.equal(isItemBookmarked(state, 'diagram', SAMPLE_DIAGRAM.targetId), true);
  assert.deepEqual(getItemCollectionIds(state, 'diagram', SAMPLE_DIAGRAM.targetId), ['col-core-arch']);
});

test('filterSavedBookmarks, computeCollectionCounts, quickToggleBookmark, and loadBookmarkStore work end-to-end', () => {
  let state = createInitialBookmarkStore();
  state = quickToggleBookmark(state, SAMPLE_DOC, undefined, '2026-12-11T12:00:00Z').nextState;
  state = quickToggleBookmark(state, SAMPLE_API, undefined, '2026-12-11T12:01:00Z').nextState;
  state = toggleBookmarkInCollection(state, SAMPLE_DIAGRAM, 'col-runbooks', '2026-12-11T12:02:00Z');

  const counts = computeCollectionCounts(state);
  assert.equal(counts['col-core-arch'], 1);
  assert.equal(counts['col-api-contracts'], 1);
  assert.equal(counts['col-runbooks'], 1);

  assert.equal(filterSavedBookmarks(state, { kind: 'api' }).length, 1);
  assert.equal(filterSavedBookmarks(state, { collectionId: 'col-runbooks' })[0].targetId, 'diag-helios-wal');
  assert.equal(filterSavedBookmarks(state, { query: 'telemetry' })[0].targetId, 'ep-ingest-telemetry');

  // Roundtrip serialization through loadBookmarkStore
  const hydrated = loadBookmarkStore(JSON.stringify(state));
  assert.equal(hydrated.bookmarks.length, 3);
  assert.equal(hydrated.collections.length, 3);
});
