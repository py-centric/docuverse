import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildSearchIndex,
  collectSearchDocuments,
  querySearchIndex,
} from '../src/utils/searchIndex.ts';
import {
  INITIAL_API_ENDPOINTS,
  INITIAL_DIAGRAMS,
  INITIAL_DOC_PAGES,
  INITIAL_PROJECTS,
  INITIAL_RELEASES,
} from '../src/data/portalData.ts';

const REPO_ROOT = process.cwd();
const DIST_HTML = path.join(REPO_ROOT, 'dist', 'index.html');
const MANIFEST_PATH = path.join(REPO_ROOT, 'docs.manifest.json');

function buildPortalIndex() {
  const docs = collectSearchDocuments(
    INITIAL_PROJECTS,
    INITIAL_DOC_PAGES,
    INITIAL_API_ENDPOINTS,
    INITIAL_DIAGRAMS,
    INITIAL_RELEASES
  );
  return buildSearchIndex(docs);
}

test('AC1: built HTML contains zero CDN URLs', () => {
  assert.ok(fs.existsSync(DIST_HTML), 'dist/index.html must exist after a production build');

  const html = fs.readFileSync(DIST_HTML, 'utf8');

  // Every resource attribute must be same-origin (root-relative) or inert.
  // No http(s):// third-party CDN host may appear in the built HTML.
  const resourceUrls = [];
  const attributeRegex = /(?:src|href)="([^"]*)"/g;
  let match;
  while ((match = attributeRegex.exec(html)) !== null) {
    resourceUrls.push(match[1]);
  }

  assert.ok(resourceUrls.length > 0, 'built HTML should reference its assets');
  for (const url of resourceUrls) {
    assert.ok(
      !/^https?:\/\//i.test(url),
      `resource URL must be same-origin, not absolute/CDN: ${url}`
    );
    assert.ok(
      url.startsWith('/') ||
        url.startsWith('#') ||
        url.startsWith('?') ||
        url.startsWith('data:') ||
        url.startsWith('blob:'),
      `unexpected resource URL: ${url}`
    );
  }

  assert.ok(
    !/https?:\/\//.test(html),
    'built HTML markup must not contain any absolute http(s) URL (zero CDN)'
  );
});

test('AC2: docs manifest loads and validates', () => {
  assert.ok(fs.existsSync(MANIFEST_PATH), 'docs.manifest.json must exist at repo root');

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

  assert.equal(manifest.schemaVersion, '1.0', 'manifest schema version must be 1.0');
  assert.ok(manifest.project && typeof manifest.project.id === 'string');
  assert.equal(manifest.project.id, 'docuverse');
  assert.equal(manifest.project.layer, 'L3');
  assert.equal(manifest.project.sensitivity, 'internal');
  assert.ok(
    Array.isArray(manifest.sources) && manifest.sources.length >= 1,
    'manifest must declare at least one source'
  );
  for (const source of manifest.sources) {
    assert.ok(
      source.id && source.kind && source.path,
      `every source needs id, kind, and path: ${JSON.stringify(source)}`
    );
  }
  assert.ok(
    manifest.entrypoints && typeof manifest.entrypoints.overview === 'string',
    'manifest entrypoints.overview must be defined'
  );

  // Entrypoint files referenced by the manifest must exist on disk.
  const entrypointFiles = Object.values(manifest.entrypoints).filter(
    (value) => typeof value === 'string'
  );
  for (const file of entrypointFiles) {
    assert.ok(
      fs.existsSync(path.join(REPO_ROOT, file)),
      `manifest entrypoint file missing: ${file}`
    );
  }

  // The docs registry, when present, must reference this manifest.
  const registryPath = path.join(REPO_ROOT, 'docs.registry.json');
  if (fs.existsSync(registryPath)) {
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    assert.ok(
      Array.isArray(registry.manifests) &&
        registry.manifests.includes('./docs.manifest.json'),
      'docs.registry.json must list ./docs.manifest.json'
    );
  }
});

test('AC3: docs indexing is deterministic across repeated builds', () => {
  const indexA = buildPortalIndex();
  const indexB = buildPortalIndex();

  assert.ok(indexA.stats.totalDocuments > 0, 'index must contain documents');
  assert.ok(indexA.stats.uniqueTokens > 0, 'index must contain tokens');

  assert.equal(
    indexA.stats.totalDocuments,
    indexB.stats.totalDocuments,
    'document count must be stable across rebuilds'
  );
  assert.equal(
    indexA.stats.uniqueTokens,
    indexB.stats.uniqueTokens,
    'unique token count must be stable across rebuilds'
  );
  assert.deepEqual(
    [...indexA.postings.keys()].sort(),
    [...indexB.postings.keys()].sort(),
    'posting token set must be stable across rebuilds'
  );
  assert.deepEqual(
    [...indexA.documents.entries()].sort(),
    [...indexB.documents.entries()].sort(),
    'indexed document set must be stable across rebuilds'
  );
});

test('AC4: search and routing resolve known documents', () => {
  const index = buildPortalIndex();

  // Search: a known indexed term returns results topped by the expected doc.
  const results = querySearchIndex(index, 'RingBuffer');
  assert.ok(results.length > 0, 'search must return results for an indexed term');
  assert.equal(
    results[0].doc.targetId,
    'helios-ringbuffer',
    'top search result must route to the expected document'
  );

  // Search supports project-scoped routing filters.
  const filtered = querySearchIndex(index, '', { projectId: 'helios-runtime' });
  assert.ok(filtered.length > 0, 'project-scoped search must return results');
  assert.ok(
    filtered.every((r) => r.doc.projectId === 'helios-runtime'),
    'every project-scoped result must belong to the requested project'
  );

  // Routing: doc page ids are unique and every doc references a known project.
  const docIds = INITIAL_DOC_PAGES.map((doc) => doc.id);
  assert.equal(
    new Set(docIds).size,
    docIds.length,
    'document ids used for routing must be unique'
  );
  const projectIds = new Set(INITIAL_PROJECTS.map((project) => project.id));
  for (const doc of INITIAL_DOC_PAGES) {
    assert.ok(
      projectIds.has(doc.projectId),
      `doc ${doc.id} must reference a known project for routing`
    );
  }

  const byId = new Map(INITIAL_DOC_PAGES.map((doc) => [doc.id, doc]));
  assert.ok(
    byId.has('aether-mesh-routing'),
    'routing table must contain known documents'
  );
});

test('AC5: missing documents fail closed', () => {
  const index = buildPortalIndex();

  // A missing document id is absent from the index: never fabricate an entry
  // for an unresolvable identifier.
  assert.equal(
    index.documents.get('doc:does-not-exist-missing-doc'),
    undefined,
    'missing document id must not be present in the index'
  );

  // A nonsense query yields no results: search must fail closed instead of
  // returning best-effort guesses for unresolvable terms.
  const nonsense = querySearchIndex(index, 'qwertyuiop-asdfghjkl-zxcvbnm');
  assert.equal(nonsense.length, 0, 'nonsense query must return zero results');

  // A query scoped to an unknown project returns nothing.
  const unknownProject = querySearchIndex(index, 'RingBuffer', {
    projectId: 'no-such-project',
  });
  assert.equal(
    unknownProject.length,
    0,
    'search scoped to an unknown project must fail closed'
  );

  // Indexing drops docs whose project is missing (fail closed at ingest).
  const orphanedPage = { ...INITIAL_DOC_PAGES[0], id: 'orphan-doc', projectId: 'no-such-project' };
  const orphaned = collectSearchDocuments(
    INITIAL_PROJECTS,
    [...INITIAL_DOC_PAGES, orphanedPage],
    INITIAL_API_ENDPOINTS,
    INITIAL_DIAGRAMS,
    INITIAL_RELEASES
  );
  assert.ok(
    orphaned.every((doc) => doc.projectId !== 'no-such-project'),
    'docs with missing projects must be excluded from the index'
  );
  const expectedDocEntries = INITIAL_DOC_PAGES.reduce(
    (total, page) => total + Object.keys(page.snapshots).length,
    0
  );
  assert.equal(
    orphaned.filter((doc) => doc.id.startsWith('doc:')).length,
    expectedDocEntries,
    'known docs must still be indexed when an orphan is present'
  );
});
