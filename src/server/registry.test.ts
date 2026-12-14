import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildRegistryProject,
  summarizeAdrs,
  summarizeArchitecture,
  summarizeMarkdown,
  summarizeOpenApi,
} from './registry';

function fixtureRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'docuverse-registry-'));
}

test('summarizes pc_sitemap Architecture IR', () => {
  const root = fixtureRoot();
  const file = path.join(root, 'arch-ir.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      schema_version: 'pc-sitemap.arch/v1',
      generated_at: '2026-12-12T00:00:00Z',
      provenance: { commit_sha: 'abc123' },
      nodes: [
        {
          id: 'endpoint:/api/v1/projects',
          kind: 'API_ENDPOINT',
          label: '/api/v1/projects',
          trust_zone: 'INTERNAL',
          evidence: [{ file: 'server.ts', line_start: 10 }],
        },
        {
          id: 'screen:/projects',
          kind: 'CLIENT_SCREEN',
          label: 'Projects',
          trust_zone: 'PUBLIC',
          evidence: [{ file: 'App.tsx', line_start: 20 }],
        },
      ],
      edges: [{ source: 'screen:/projects', target: 'endpoint:/api/v1/projects', kind: 'CALLS' }],
    }),
  );

  const summary = summarizeArchitecture(file);
  assert.equal(summary.schemaVersion, 'pc-sitemap.arch/v1');
  assert.equal(summary.nodeCount, 2);
  assert.equal(summary.edgeCount, 1);
  assert.equal(summary.evidenceCount, 2);
  assert.equal(summary.nodeKinds.API_ENDPOINT, 1);
  assert.equal(summary.trustZones.PUBLIC, 1);
  assert.equal(summary.edgeKinds.CALLS, 1);
  assert.equal(summary.commit, 'abc123');
  fs.rmSync(root, { recursive: true, force: true });
});

test('summarizes Markdown, Mermaid, OpenAPI, and ADRs', () => {
  const root = fixtureRoot();
  const docs = path.join(root, 'docs');
  fs.mkdirSync(docs, { recursive: true });
  fs.writeFileSync(
    path.join(docs, 'overview.md'),
    '---\ntitle: Overview\n---\n# Overview\n\n```mermaid\nflowchart LR\nA-->B\n```\n',
  );
  fs.writeFileSync(
    path.join(docs, 'ADR-001-test.md'),
    '# ADR-001: Test Decision\n\n- **Status**: ACCEPTED\n',
  );
  const openapi = path.join(root, 'openapi.yaml');
  fs.writeFileSync(
    openapi,
    'openapi: 3.1.0\ninfo:\n  title: Test API\n  version: 1.0.0\npaths:\n  /health:\n    get:\n      operationId: health\n',
  );

  const markdown = summarizeMarkdown(docs);
  assert.equal(markdown.totalFiles, 2);
  assert.equal(markdown.mermaidBlocks, 1);
  assert.ok(markdown.files.some((file) => file.title === 'Overview'));

  const api = summarizeOpenApi(openapi);
  assert.equal(api.title, 'Test API');
  assert.equal(api.operationCount, 1);
  assert.deepEqual(api.operations[0], {
    method: 'GET',
    path: '/health',
    operationId: 'health',
  });

  const adrs = summarizeAdrs(docs);
  assert.equal(adrs.total, 1);
  assert.equal(adrs.records[0].id, 'ADR-001');
  assert.equal(adrs.records[0].status, 'ACCEPTED');

  fs.rmSync(root, { recursive: true, force: true });
});

test('builds a registry project from a manifest', () => {
  const root = fixtureRoot();
  fs.writeFileSync(path.join(root, 'README.md'), '# Fixture\n');
  fs.writeFileSync(
    path.join(root, 'arch-ir.json'),
    JSON.stringify({
      schema_version: 'pc-sitemap.arch/v1',
      nodes: [],
      edges: [],
    }),
  );
  const manifest = path.join(root, 'docs.manifest.json');
  fs.writeFileSync(
    manifest,
    JSON.stringify({
      schemaVersion: '1.0',
      project: {
        id: 'fixture',
        name: 'Fixture',
        version: '1.0.0',
        layer: 'L3',
        engagementTier: 'internal',
        licensePosture: 'proprietary-commercial',
        sensitivity: 'internal',
      },
      sources: [
        { id: 'readme', kind: 'markdown', path: 'README.md' },
        { id: 'arch', kind: 'pc-sitemap-arch-ir', path: 'arch-ir.json' },
        { id: 'missing', kind: 'openapi', path: 'missing.yaml', optional: true },
      ],
    }),
  );

  const project = buildRegistryProject(manifest);
  assert.equal(project.project.id, 'fixture');
  assert.equal(project.markdown?.totalFiles, 1);
  assert.equal(project.architecture?.nodeCount, 0);
  assert.equal(
    project.sources.find((source) => source.id === 'missing')?.status,
    'missing',
  );
  fs.rmSync(root, { recursive: true, force: true });
});
