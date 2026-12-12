import test from 'node:test';
import assert from 'node:assert/strict';
import type { ApiEndpoint } from '../types/docs';
import {
  buildJsonTreeFromValue,
  buildMockResponseForStatus,
  collectExpandableNodeIds,
  executeConsoleRequest,
} from './apiResponseSchemas';

const SAMPLE_ENDPOINT: ApiEndpoint = {
  id: 'ep-routes-active',
  projectId: 'nexus-gateway',
  version: 'v1.2.0',
  method: 'GET',
  path: '/v1/routes/active',
  summary: 'Inspect active EWMA mesh routes',
  description: 'Returns consistent hash ring weights.',
  sourceEngine: 'openapi',
  sourceOrigin: 'spec/openapi-v1.2.yaml',
  auth: 'Bearer JWT (mesh:read)',
  params: [
    { name: 'cluster', in: 'query', type: 'string', required: true, description: 'Cluster ID.', example: 'prod-eu-01' },
    { name: 'include_draining', in: 'query', type: 'boolean', required: false, description: 'Include draining.', example: 'true' },
  ],
  responseStatus: 200,
  responseExample: JSON.stringify({
    revision: 42,
    policy: 'ewma-consistent-hash',
    zones: [
      { zone: 'eu-west-2', weight: 0.62, healthy: true },
      { zone: 'us-east-1', weight: 0.38, healthy: true },
    ],
  }),
};

const POST_ENDPOINT: ApiEndpoint = {
  id: 'ep-deployments-rollback',
  projectId: 'aether-core',
  version: 'v1.2.0',
  method: 'POST',
  path: '/v1/deployments/{projectId}/rollback',
  summary: 'Execute atomic rollback',
  description: 'Swaps symlink.',
  sourceEngine: 'zensical',
  sourceOrigin: 'docs/pipelines.md',
  auth: 'Bearer JWT (deploy:admin)',
  params: [
    { name: 'projectId', in: 'path', type: 'string', required: true, description: 'Project ID.', example: 'aether-core' },
  ],
  requestExample: JSON.stringify({ targetReleaseId: 'dep-901', reason: 'Canary gate' }, null, 2),
  responseStatus: 200,
  responseExample: JSON.stringify({ rolledBack: true, activeReleaseId: 'dep-901' }),
};

test('buildJsonTreeFromValue constructs recursive object and array nodes with expandable IDs', () => {
  const tree = buildJsonTreeFromValue({
    revision: 42,
    zones: [{ zone: 'eu-west-2', weight: 0.62 }],
    nullable: null,
  });

  assert.equal(tree.type, 'object');
  assert.equal(tree.itemCount, 3);
  const zonesNode = tree.children?.find((c) => c.key === 'zones');
  assert.equal(zonesNode?.type, 'array');
  assert.equal(zonesNode?.itemCount, 1);
  assert.equal(zonesNode?.children?.[0].type, 'object');

  const expandableIds = collectExpandableNodeIds(tree);
  assert.deepEqual(expandableIds, ['root', 'root.zones', 'root.zones[0]']);
});

test('buildMockResponseForStatus returns distinct structured 200, 400, and 500 variants', () => {
  const ok = buildMockResponseForStatus(SAMPLE_ENDPOINT, '200');
  const bad = buildMockResponseForStatus(SAMPLE_ENDPOINT, '400');
  const fault = buildMockResponseForStatus(SAMPLE_ENDPOINT, '500');

  assert.equal(ok.status, 200);
  assert.ok(ok.rawJson.includes('ewma-consistent-hash'));

  assert.equal(bad.status, 400);
  assert.ok(bad.rawJson.includes('INVALID_REQUEST_PARAMETER'));
  assert.ok(bad.rawJson.includes('cluster'));

  assert.equal(fault.status, 500);
  assert.ok(fault.rawJson.includes('UPSTREAM_RUNTIME_FAULT'));
  assert.ok(fault.rawJson.includes('retryable'));
});

test('executeConsoleRequest validates invalid JSON body and required parameters cleanly', () => {
  const invalidJson = executeConsoleRequest({
    endpoint: POST_ENDPOINT,
    paramValues: {},
    customHeaders: [],
    bodyText: '{ broken json',
    authToken: 'tok_123',
    simulateStatus: 'auto',
  });
  assert.equal(invalidJson.ok, false);
  assert.ok(invalidJson.validationError?.includes('Invalid JSON request body'));

  const missingReqParam = executeConsoleRequest({
    endpoint: SAMPLE_ENDPOINT,
    paramValues: { 'ep-routes-active:cluster': '' },
    customHeaders: [],
    bodyText: '',
    authToken: 'tok_123',
    simulateStatus: 'auto',
  });
  assert.equal(missingReqParam.ok, true);
  assert.equal(missingReqParam.status, 400);
  assert.ok(missingReqParam.rawJson.includes("Required query parameter 'cluster'"));
});

test('executeConsoleRequest echoes live parameters, headers, and body into 200 response', () => {
  const res = executeConsoleRequest({
    endpoint: POST_ENDPOINT,
    paramValues: { 'ep-deployments-rollback:projectId': 'helios-runtime' },
    customHeaders: [{ key: 'X-Trace-Region', value: 'eu-west-2' }],
    bodyText: JSON.stringify({ targetReleaseId: 'dep-999', reason: 'Rollback test' }),
    authToken: 'tok_live',
    simulateStatus: '200',
  });

  assert.equal(res.ok, true);
  assert.equal(res.status, 200);
  assert.equal(res.requestUrl, 'https://api.docatlas.dev/v1/deployments/helios-runtime/rollback');
  assert.equal(res.requestHeaders['X-Trace-Region'], 'eu-west-2');
  assert.equal(res.body.activeReleaseId, 'dep-999');
  assert.ok(res.sizeBytes > 50);
});
