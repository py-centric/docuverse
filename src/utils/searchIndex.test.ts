import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_API_ENDPOINTS,
  INITIAL_DIAGRAMS,
  INITIAL_DOC_PAGES,
  INITIAL_PROJECTS,
  INITIAL_RELEASES,
} from '../data/portalData';
import {
  buildSearchIndex,
  collectSearchDocuments,
  computeSearchFacetCounts,
  querySearchIndex,
  recordSearchQuery,
  removeSearchQuery,
  tokenize,
} from './searchIndex';

test('tokenize splits compound Rust/Sphinx/path identifiers cleanly', () => {
  const tokens = tokenize('helios_runtime::RingBuffer /v1/routes/active');
  assert.ok(tokens.includes('ringbuffer'));
  assert.ok(tokens.includes('helios'));
  assert.ok(tokens.includes('routes'));
  assert.ok(tokens.includes('active'));
});

test('buildSearchIndex indexes documents across all four documentation engines', () => {
  const docs = collectSearchDocuments(
    INITIAL_PROJECTS,
    INITIAL_DOC_PAGES,
    INITIAL_API_ENDPOINTS,
    INITIAL_DIAGRAMS,
    INITIAL_RELEASES
  );
  const index = buildSearchIndex(docs);
  assert.ok(index.stats.totalDocuments >= 15);
  assert.ok(index.stats.uniqueTokens > 80);
  assert.ok(index.stats.byEngine.zensical > 0);
  assert.ok(index.stats.byEngine.cargo > 0);
  assert.ok(index.stats.byEngine.sphinx > 0);
  assert.ok(index.stats.byEngine.openapi > 0);
});

test('querySearchIndex ranks RingBuffer doc highest and supports engine/project filtering', () => {
  const docs = collectSearchDocuments(
    INITIAL_PROJECTS,
    INITIAL_DOC_PAGES,
    INITIAL_API_ENDPOINTS,
    INITIAL_DIAGRAMS,
    INITIAL_RELEASES
  );
  const index = buildSearchIndex(docs);

  const results = querySearchIndex(index, 'RingBuffer');
  assert.ok(results.length > 0);
  assert.equal(results[0].doc.targetId, 'helios-ringbuffer');

  const sphinxOnly = querySearchIndex(index, 'TelemetryClient', { engine: 'sphinx' });
  assert.ok(sphinxOnly.length > 0);
  assert.ok(sphinxOnly.every((r) => r.doc.engine === 'sphinx'));
});

test('querySearchIndex filters by repository, document type (guide vs api vs reference), and last-modified date', () => {
  const docs = collectSearchDocuments(
    INITIAL_PROJECTS,
    INITIAL_DOC_PAGES,
    INITIAL_API_ENDPOINTS,
    INITIAL_DIAGRAMS,
    INITIAL_RELEASES
  );
  const index = buildSearchIndex(docs);

  const guidesOnly = querySearchIndex(index, '', { docType: 'guide', limit: 50 });
  assert.ok(guidesOnly.length > 0);
  assert.ok(guidesOnly.every((r) => r.doc.docType === 'guide' && r.doc.engine === 'zensical'));

  const apisOnly = querySearchIndex(index, '', { docType: 'api', limit: 50 });
  assert.ok(apisOnly.length > 0);
  assert.ok(apisOnly.every((r) => r.doc.docType === 'api' && r.doc.kind === 'api'));

  const refsOnly = querySearchIndex(index, '', { docType: 'reference', limit: 50 });
  assert.ok(refsOnly.length > 0);
  assert.ok(
    refsOnly.every(
      (r) => r.doc.docType === 'reference' && (r.doc.engine === 'cargo' || r.doc.engine === 'sphinx' || r.doc.engine === 'openapi')
    )
  );

  // Last 7 days from 2026-12-03 -> updated >= 2026-11-26
  const recent7d = querySearchIndex(index, '', { dateRange: '7d', limit: 50 });
  assert.ok(recent7d.length > 0);
  assert.ok(recent7d.every((r) => r.doc.updatedAt >= '2026-11-26'));

  // Older than 90 days from 2026-12-03 -> updated < 2026-09-04
  const olderDocs = querySearchIndex(index, '', { dateRange: 'older', limit: 50 });
  assert.ok(olderDocs.length > 0);
  assert.ok(olderDocs.every((r) => r.doc.updatedAt < '2026-09-04'));

  // Combined repository + document type + updatedAfter cutoff
  const combined = querySearchIndex(index, 'routing', {
    projectId: 'aether-core',
    docType: 'guide',
    updatedAfter: '2026-11-01',
  });
  assert.ok(combined.length > 0);
  assert.ok(
    combined.every(
      (r) =>
        r.doc.projectId === 'aether-core' &&
        r.doc.docType === 'guide' &&
        r.doc.updatedAt >= '2026-11-01'
    )
  );
});

test('computeSearchFacetCounts and sortBy return accurate repository, docType, and date counts and chronological ordering', () => {
  const docs = collectSearchDocuments(
    INITIAL_PROJECTS,
    INITIAL_DOC_PAGES,
    INITIAL_API_ENDPOINTS,
    INITIAL_DIAGRAMS,
    INITIAL_RELEASES
  );
  const index = buildSearchIndex(docs);

  const counts = computeSearchFacetCounts(index, '');
  assert.equal(counts.byProject.all, index.stats.totalDocuments);
  assert.ok(counts.byDocType.guide > 0);
  assert.ok(counts.byDocType.api > 0);
  assert.ok(counts.byDocType.reference > 0);
  assert.ok(counts.byDateRange['7d'] > 0);
  assert.ok(counts.byDateRange.older > 0);

  const newestFirst = querySearchIndex(index, '', { sortBy: 'newest', limit: 20 });
  assert.ok(newestFirst.length >= 2);
  assert.ok(newestFirst[0].doc.updatedAt >= newestFirst[newestFirst.length - 1].doc.updatedAt);

  const oldestFirst = querySearchIndex(index, '', { sortBy: 'oldest', limit: 20 });
  assert.ok(oldestFirst.length >= 2);
  assert.ok(oldestFirst[0].doc.updatedAt <= oldestFirst[oldestFirst.length - 1].doc.updatedAt);
});

test('recordSearchQuery and removeSearchQuery deduplicate, promote most recent first, and cap at 5 queries', () => {
  let history: string[] = [];
  history = recordSearchQuery(history, '  RingBuffer  ');
  history = recordSearchQuery(history, 'TelemetryClient');
  history = recordSearchQuery(history, 'EWMA failover');
  history = recordSearchQuery(history, '/v1/routes/active');
  history = recordSearchQuery(history, 'Zero-downtime canary');
  assert.deepEqual(history, [
    'Zero-downtime canary',
    '/v1/routes/active',
    'EWMA failover',
    'TelemetryClient',
    'RingBuffer',
  ]);

  // Adding a 6th distinct query drops the oldest ('RingBuffer')
  history = recordSearchQuery(history, 'Cargo struct');
  assert.equal(history.length, 5);
  assert.equal(history[0], 'Cargo struct');
  assert.ok(!history.includes('RingBuffer'));

  // Re-running an existing query (case-insensitive) promotes it to index 0 without duplicating
  history = recordSearchQuery(history, 'telemetryclient');
  assert.equal(history.length, 5);
  assert.equal(history[0], 'telemetryclient');
  assert.equal(
    history.filter((q) => q.toLowerCase() === 'telemetryclient').length,
    1
  );

  // Empty or whitespace-only query does not mutate history
  const unchanged = recordSearchQuery(history, '   ');
  assert.deepEqual(unchanged, history);

  // Removing a single query works cleanly
  const afterRemove = removeSearchQuery(history, 'EWMA failover');
  assert.equal(afterRemove.length, 4);
  assert.ok(!afterRemove.includes('EWMA failover'));
});



