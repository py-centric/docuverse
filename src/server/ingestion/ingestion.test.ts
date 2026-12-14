/**
 * Unit tests for all 4 ingestion adapters using fixtures.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  sphinxAdapter,
  zensicalAdapter,
  cargoAdapter,
  openapiAdapter,
  detectEngine,
  ingestExternalDocs,
} from './index';

const FIXTURES_ROOT = path.resolve('tests/fixtures');

test('sphinxAdapter: detects Sphinx projects via objects.inv', () => {
  const root = path.join(FIXTURES_ROOT, 'sphinx');
  assert.equal(sphinxAdapter.detect(root), true);
  assert.equal(sphinxAdapter.detect('/nonexistent'), false);
});

test('sphinxAdapter: ingests objects.inv and HTML files', async () => {
  const root = path.join(FIXTURES_ROOT, 'sphinx');
  const result = await sphinxAdapter.ingest(root, 'test-sphinx');

  assert.ok(result.project.id === 'test-sphinx');
  assert.ok(result.project.name === 'test-sphinx');
  assert.ok(result.project.engine === 'sphinx');
  assert.ok(result.project.language === 'Python');
  assert.ok(result.docs.length >= 3); // module, class, function at minimum
  assert.ok(result.diagrams.length === 0); // No mermaid in HTML fixtures

  // Check specific docs exist
  const titles = result.docs.map(d => d.title).sort();
  assert.ok(titles.some(t => t.includes('MyClass')));
  assert.ok(titles.some(t => t.includes('my_function')));
  assert.ok(titles.some(t => t.includes('TestProject')));

  // Check symbols extracted
  const classDoc = result.docs.find(d => d.title.includes('MyClass'));
  assert.ok(classDoc);
  assert.ok(classDoc.symbols.length > 0);
});

test('zensicalAdapter: detects Zensical projects via zensical.toml', () => {
  const root = path.join(FIXTURES_ROOT, 'zensical');
  assert.equal(zensicalAdapter.detect(root), true);
});

test('zensicalAdapter: detects Zensical projects via site/manifest.json', () => {
  const root = path.join(FIXTURES_ROOT, 'zensical');
  // Remove zensical.toml temporarily
  const tomlPath = path.join(root, 'zensical.toml');
  const backup = fs.readFileSync(tomlPath, 'utf8');
  fs.unlinkSync(tomlPath);
  try {
    assert.equal(zensicalAdapter.detect(root), true);
  } finally {
    fs.writeFileSync(tomlPath, backup);
  }
});

test('zensicalAdapter: ingests zensical.toml and markdown files', async () => {
  const root = path.join(FIXTURES_ROOT, 'zensical');
  const result = await zensicalAdapter.ingest(root, 'test-zensical');

  assert.ok(result.project.id === 'test-zensical');
  assert.ok(result.project.name === 'Test Zensical Project');
  assert.ok(result.project.engine === 'zensical');
  assert.ok(result.project.language === 'TypeScript');
  assert.ok(result.project.latestVersion === 'v2.0.0');
  assert.ok(result.docs.length === 4); // getting-started, guide-one, guide-two, api/reference

  const titles = result.docs.map(d => d.title).sort();
  assert.deepEqual(titles, ['API Reference', 'Getting Started', 'Guide One', 'Guide Two']);

  // Check sensitivity
  const internalDoc = result.docs.find(d => d.sensitivity === 'internal');
  assert.ok(internalDoc);
  assert.equal(internalDoc.title, 'Guide One');

  const publicDocs = result.docs.filter(d => d.sensitivity === 'public');
  assert.equal(publicDocs.length, 3);

  // Check mermaid diagrams extracted
  assert.ok(result.diagrams.length >= 1);
  const diagram = result.diagrams.find(d => d.mermaidCode.includes('flowchart'));
  assert.ok(diagram);
});

test('cargoAdapter: detects Cargo projects via rustdoc JSON', () => {
  const root = path.join(FIXTURES_ROOT, 'cargo');
  assert.equal(cargoAdapter.detect(root), true);
});

test('cargoAdapter: ingests rustdoc JSON and builds docs', async () => {
  const root = path.join(FIXTURES_ROOT, 'cargo');
  const result = await cargoAdapter.ingest(root, 'test-cargo');

  assert.ok(result.project.id === 'test-cargo');
  assert.ok(result.project.name === 'test_crate');
  assert.ok(result.project.engine === 'cargo');
  assert.ok(result.project.language === 'Rust');
  assert.ok(result.project.latestVersion === '1.0.0');

  // Should have RingBuffer, TelemetryClient, TelemetryEvent, ExperimentalFeature
  // PrivateStruct should be filtered out (internal path)
  assert.ok(result.docs.length >= 4);

  const titles = result.docs.map(d => d.title).sort();
  assert.ok(titles.some(t => t.includes('RingBuffer')));
  assert.ok(titles.some(t => t.includes('TelemetryClient')));
  assert.ok(titles.some(t => t.includes('TelemetryEvent')));
  assert.ok(titles.some(t => t.includes('ExperimentalFeature')));

  // Check no private struct
  assert.ok(!titles.some(t => t.includes('PrivateStruct')));

  // Check stability tags
  const ringBufferDoc = result.docs.find(d => d.title.includes('RingBuffer'));
  assert.ok(ringBufferDoc);
  assert.ok(ringBufferDoc.tags.includes('stable'));

  const experimentalDoc = result.docs.find(d => d.title.includes('ExperimentalFeature'));
  assert.ok(experimentalDoc);
  assert.ok(experimentalDoc.tags.includes('feature-gated'));

  // Check cargoSymbols in sections
  assert.ok(ringBufferDoc.snapshots['1.0.0'].sections[0].cargoSymbols);
  const symbols = ringBufferDoc.snapshots['1.0.0'].sections[0].cargoSymbols!;
  assert.ok(symbols.length >= 1);
  assert.equal(symbols[0].kind, 'struct');

  // Check module hierarchy diagram
  assert.ok(result.diagrams.length >= 1);
  const modDiagram = result.diagrams.find(d => d.id === 'test-cargo-module-hierarchy');
  assert.ok(modDiagram);
  assert.ok(modDiagram.mermaidCode.includes('graph TD'));
});

test('openapiAdapter: detects OpenAPI projects via openapi.json', () => {
  const root = path.join(FIXTURES_ROOT, 'openapi');
  assert.equal(openapiAdapter.detect(root), true);
});

test('openapiAdapter: ingests OpenAPI 3.1 spec and builds docs + endpoints', async () => {
  const root = path.join(FIXTURES_ROOT, 'openapi');
  const result = await openapiAdapter.ingest(root, 'test-openapi');

  assert.ok(result.project.id === 'test-openapi');
  assert.ok(result.project.name === 'Test API');
  assert.ok(result.project.engine === 'openapi');
  assert.ok(result.project.language === 'OpenAPI 3.1');
  assert.ok(result.project.latestVersion === '1.2.0');

  // Should have operation docs + schema docs
  assert.ok(result.docs.length >= 6); // 5 endpoints + schemas

  // Check operation docs
  const endpointDocs = result.docs.filter(d => d.category === 'API Reference');
  assert.ok(endpointDocs.length >= 5); // health, listUsers, createUser, getUser, updateUser, deleteUser, getMetrics

  const titles = endpointDocs.map(d => d.title).sort();
  assert.ok(titles.some(t => t.includes('GET /health')));
  assert.ok(titles.some(t => t.includes('GET /users')));
  assert.ok(titles.some(t => t.includes('POST /users')));
  assert.ok(titles.some(t => t.includes('GET /users/{userId}')));
  assert.ok(titles.some(t => t.includes('PATCH /users/{userId}')));
  assert.ok(titles.some(t => t.includes('DELETE /users/{userId}')));
  assert.ok(titles.some(t => t.includes('GET /metrics')));

  // Check schema docs
  const schemaDocs = result.docs.filter(d => d.category === 'Schema Reference');
  assert.ok(schemaDocs.length >= 6); // HealthResponse, User, UserListResponse, CreateUserRequest, UpdateUserRequest, UserResponse, MetricsResponse

  // Check API overview diagram
  assert.ok(result.diagrams.length >= 1);
  const apiDiagram = result.diagrams.find(d => d.id === 'test-openapi-api-overview');
  assert.ok(apiDiagram);
  assert.ok(apiDiagram.mermaidCode.includes('graph LR'));
});

test('detectEngine: correctly identifies engine from fixtures', () => {
  assert.equal(detectEngine(path.join(FIXTURES_ROOT, 'sphinx'))?.engine, 'sphinx');
  assert.equal(detectEngine(path.join(FIXTURES_ROOT, 'zensical'))?.engine, 'zensical');
  assert.equal(detectEngine(path.join(FIXTURES_ROOT, 'cargo'))?.engine, 'cargo');
  assert.equal(detectEngine(path.join(FIXTURES_ROOT, 'openapi'))?.engine, 'openapi');
  assert.equal(detectEngine('/nonexistent'), null);
});

test('ingestExternalDocs: routes to correct adapter', async () => {
  const sphinxResult = await ingestExternalDocs(
    path.join(FIXTURES_ROOT, 'sphinx'),
    'test-sphinx-auto'
  );
  assert.ok(sphinxResult.docs.length > 0);

  const zensicalResult = await ingestExternalDocs(
    path.join(FIXTURES_ROOT, 'zensical'),
    'test-zensical-auto'
  );
  assert.ok(zensicalResult.docs.length > 0);

  const cargoResult = await ingestExternalDocs(
    path.join(FIXTURES_ROOT, 'cargo'),
    'test-cargo-auto'
  );
  assert.ok(cargoResult.docs.length > 0);

  const openapiResult = await ingestExternalDocs(
    path.join(FIXTURES_ROOT, 'openapi'),
    'test-openapi-auto'
  );
  assert.ok(openapiResult.docs.length > 0);
});

test('ingestExternalDocs: returns warnings for unknown engine', async () => {
  const result = await ingestExternalDocs(
    '/nonexistent',
    'test-unknown',
    'unknown-engine'
  );
  assert.ok(result.warnings.length > 0);
  assert.ok(result.warnings[0].includes('No adapter found'));
});