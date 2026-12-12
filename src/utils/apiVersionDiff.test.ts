import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_API_ENDPOINTS, INITIAL_PROJECTS } from '../data/portalData';
import {
  API_VERSION_CATALOG,
  buildApiVersionSnapshots,
  computeApiVersionDiff,
  filterApiDiffEntries,
  formatApiDiffAsMarkdown,
} from './apiVersionDiff';

test('computeApiVersionDiff detects breaking changes, deprecated fields, and added endpoints between v1.1.1 and v1.2.0', () => {
  const report = computeApiVersionDiff('v1.1.1', 'v1.2.0', API_VERSION_CATALOG);

  assert.equal(report.direction, 'upgrade');
  assert.ok(report.summary.breakingCount >= 3, 'Expected breaking changes (removed endpoint, auth change, required header)');
  assert.ok(report.summary.deprecatedCount >= 3, 'Expected deprecated fields/params');
  assert.ok(report.summary.addedEndpointsCount >= 2, 'Expected newly added endpoints');

  assert.ok(
    report.changes.some(
      (c) => c.category === 'breaking' && c.kind === 'endpoint-removed' && c.path === '/v1/routes/static'
    ),
    'Should detect removed /v1/routes/static endpoint'
  );
  assert.ok(
    report.changes.some(
      (c) => c.category === 'breaking' && c.kind === 'auth-breaking' && c.path === '/v1/telemetry/ingest'
    ),
    'Should detect auth scheme upgrade on /v1/telemetry/ingest'
  );
  assert.ok(
    report.changes.some(
      (c) =>
        c.category === 'breaking' &&
        c.kind === 'param-required-added' &&
        c.fieldPath === 'header.X-Idempotency-Key'
    ),
    'Should detect newly required header X-Idempotency-Key'
  );
  assert.ok(
    report.changes.some(
      (c) => c.category === 'deprecated' && c.fieldPath === 'response.routedTo'
    ),
    'Should detect deprecated response field routedTo'
  );
  assert.ok(
    report.changes.some(
      (c) => c.category === 'added' && c.path === '/v1/routes/active'
    ),
    'Should detect newly added /v1/routes/active endpoint'
  );
});

test('computeApiVersionDiff detects v1.2.0 to v2.0.0-rc1 field removals, type changes, and v2 endpoints', () => {
  const report = computeApiVersionDiff('v1.2.0', 'v2.0.0-rc1', API_VERSION_CATALOG);

  assert.equal(report.direction, 'upgrade');
  assert.ok(
    report.changes.some(
      (c) => c.category === 'breaking' && c.kind === 'field-type-changed' && c.fieldPath === 'response.revision'
    ),
    'Should detect revision integer -> ULID string breaking type change'
  );
  assert.ok(
    report.changes.some(
      (c) => c.category === 'deprecated' && c.kind === 'endpoint-deprecated' && c.path === '/v1/deployments/{projectId}/rollback'
    ),
    'Should detect deprecated rollback endpoint in v2.0.0-rc1'
  );
  assert.ok(
    report.changes.some(
      (c) => c.category === 'added' && c.path === '/v2/deployments/{projectId}/cutover'
    ),
    'Should detect new v2 cutover endpoint'
  );
});

test('computeApiVersionDiff returns empty summary when comparing identical versions and detects downgrades', () => {
  const same = computeApiVersionDiff('v1.2.0', 'v1.2.0', API_VERSION_CATALOG);
  assert.equal(same.direction, 'same');
  assert.equal(same.summary.total, 0);

  const downgrade = computeApiVersionDiff('v1.2.0', 'v1.1.1', API_VERSION_CATALOG);
  assert.equal(downgrade.direction, 'downgrade');
  assert.ok(downgrade.summary.total > 0);
});

test('filterApiDiffEntries and formatApiDiffAsMarkdown filter accurately and output Markdown report', () => {
  const report = computeApiVersionDiff('v1.1.1', 'v1.2.0', API_VERSION_CATALOG);

  const breakingOnly = filterApiDiffEntries(report.changes, {
    category: 'breaking',
    projectId: 'all',
    query: '',
  });
  assert.equal(breakingOnly.length, report.summary.breakingCount);
  assert.ok(breakingOnly.every((c) => c.category === 'breaking'));

  const heliosOnly = filterApiDiffEntries(report.changes, {
    category: 'all',
    projectId: 'helios-runtime',
    query: 'occupancy',
  });
  assert.equal(heliosOnly.length, 1);
  assert.equal(heliosOnly[0].fieldPath, 'response.occupancy');

  const md = formatApiDiffAsMarkdown(report);
  assert.ok(md.includes('# API Version Diff: v1.1.1 -> v1.2.0'));
  assert.ok(md.includes('## Breaking Changes'));
  assert.ok(md.includes('## Added Endpoints'));
});

test('buildApiVersionSnapshots merges newly generated live endpoints into matching versions', () => {
  const snapshots = buildApiVersionSnapshots(
    [
      ...INITIAL_API_ENDPOINTS,
      {
        id: 'ep-custom-webhook',
        projectId: 'aether-core',
        version: 'v1.2.0',
        method: 'POST',
        path: '/v1/webhooks/custom-sync',
        summary: 'Custom webhook sync endpoint',
        description: 'Added at runtime via auto-generator.',
        sourceEngine: 'openapi',
        sourceOrigin: 'runtime',
        auth: 'Bearer JWT',
        params: [],
        responseStatus: 200,
        responseExample: '{"ok":true}',
      },
    ],
    INITIAL_PROJECTS
  );

  const report = computeApiVersionDiff('v1.1.1', 'v1.2.0', snapshots);
  assert.ok(
    report.changes.some((c) => c.category === 'added' && c.path === '/v1/webhooks/custom-sync'),
    'Live auto-generated endpoint should appear as added in v1.2.0 diff'
  );
});
