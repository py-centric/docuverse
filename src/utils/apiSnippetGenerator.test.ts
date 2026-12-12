import test from 'node:test';
import assert from 'node:assert/strict';
import type { ApiEndpoint } from '../types/docs';
import {
  SNIPPET_LANGUAGES,
  generateApiSnippet,
  inferEndpointTypeScriptContract,
  resolveEndpointRequest,
} from './apiSnippetGenerator';

const POST_ENDPOINT: ApiEndpoint = {
  id: 'ep-ingest-telemetry',
  projectId: 'nexus-gateway',
  version: 'v1.2.0',
  method: 'POST',
  path: '/v1/telemetry/ingest',
  summary: 'Ingest batched latency histograms',
  description: 'Accepts HDR histogram payloads.',
  sourceEngine: 'openapi',
  sourceOrigin: 'spec/openapi-v1.2.yaml',
  auth: 'Bearer JWT (telemetry:write)',
  params: [
    {
      name: 'X-Idempotency-Key',
      in: 'header',
      type: 'uuid',
      required: true,
      description: 'Deduplication key.',
      example: '8b2e4d10-3f1c',
    },
    {
      name: 'region',
      in: 'query',
      type: 'string',
      required: false,
      description: 'Originating edge zone.',
      example: 'eu-west-2',
    },
  ],
  requestExample: JSON.stringify(
    { service: 'checkout-edge', active: true, count: 412 },
    null,
    2
  ),
  responseStatus: 202,
  responseExample: '{"accepted":true,"ingestedSamples":412,"zone":"eu-west-2"}',
};

const ROLLBACK_ENDPOINT: ApiEndpoint = {
  id: 'ep-deployments-rollback',
  projectId: 'aether-core',
  version: 'v1.2.0',
  method: 'POST',
  path: '/v1/deployments/{projectId}/rollback',
  summary: 'Execute atomic rollback',
  description: 'Swaps symlink pointer.',
  sourceEngine: 'zensical',
  sourceOrigin: 'docs/pipelines.md',
  auth: 'Bearer JWT (deploy:admin)',
  params: [
    {
      name: 'projectId',
      in: 'path',
      type: 'string',
      required: true,
      description: 'Repository identifier.',
      example: 'aether-core',
    },
    {
      name: 'targetReleaseId',
      in: 'body',
      type: 'string',
      required: false,
      description: 'Artifact ID.',
      example: 'dep-901',
    },
  ],
  requestExample: JSON.stringify({ targetReleaseId: 'dep-901', reason: 'Canary gate' }, null, 2),
  responseStatus: 200,
  responseExample: '{"rolledBack":true}',
};

const MTLS_GET_ENDPOINT: ApiEndpoint = {
  id: 'ep-helios-stats',
  projectId: 'helios-runtime',
  version: 'v1.4.0',
  method: 'GET',
  path: '/internal/ringbuffer/metrics',
  summary: 'Read ringbuffer stats',
  description: 'Internal metrics.',
  sourceEngine: 'cargo',
  sourceOrigin: 'crates/helios/src/admin.rs',
  auth: 'mTLS SPIFFE',
  params: [
    {
      name: 'shard',
      in: 'query',
      type: 'u16',
      required: false,
      description: 'Shard index.',
      example: '0',
    },
  ],
  responseStatus: 200,
  responseExample: '{"occupancy":1284}',
};

test('SNIPPET_LANGUAGES leads with cURL, Python, TypeScript, and Go', () => {
  assert.deepEqual(
    SNIPPET_LANGUAGES.map((l) => l.id),
    ['curl', 'python', 'typescript', 'go', 'javascript']
  );
});

test('resolveEndpointRequest substitutes path, query, header, and body parameter overrides', () => {
  const resolved = resolveEndpointRequest(ROLLBACK_ENDPOINT, {
    'ep-deployments-rollback:projectId': 'helios-runtime',
    'ep-deployments-rollback:targetReleaseId': 'dep-999',
  });

  assert.equal(resolved.resolvedPath, '/v1/deployments/helios-runtime/rollback');
  assert.equal(resolved.fullUrl, 'https://api.docatlas.dev/v1/deployments/helios-runtime/rollback');
  assert.ok(resolved.bodyJson?.includes('"targetReleaseId": "dep-999"'));
  assert.ok(resolved.headers.some((h) => h.name === 'Authorization'));
  assert.ok(resolved.headers.some((h) => h.name === 'Content-Type' && h.value === 'application/json'));
});

test('inferEndpointTypeScriptContract derives typed response interface from responseExample JSON', () => {
  const contract = inferEndpointTypeScriptContract(POST_ENDPOINT);
  assert.equal(contract.typeName, 'PostV1TelemetryIngestResponse');
  assert.equal(contract.functionName, 'postV1TelemetryIngest');
  assert.ok(contract.declaration.includes('accepted: boolean;'));
  assert.ok(contract.declaration.includes('ingestedSamples: number;'));
  assert.ok(contract.declaration.includes('zone: string;'));
});

test('generateApiSnippet produces valid snippets across cURL, Python, TypeScript, Go, and JavaScript', () => {
  const overrides = { 'ep-ingest-telemetry:region': 'us-west-2' };

  const curl = generateApiSnippet(POST_ENDPOINT, 'curl', overrides);
  assert.ok(curl.includes('curl -X POST'));
  assert.ok(curl.includes('region=us-west-2'));
  assert.ok(curl.includes('X-Idempotency-Key: 8b2e4d10-3f1c'));
  assert.ok(curl.includes('-d '));

  const python = generateApiSnippet(POST_ENDPOINT, 'python', overrides);
  assert.ok(python.includes('import requests'));
  assert.ok(python.includes('"region": "us-west-2"'));
  assert.ok(python.includes('"active": True'));
  assert.ok(python.includes('requests.post('));

  const ts = generateApiSnippet(POST_ENDPOINT, 'typescript', overrides);
  assert.ok(ts.includes('export interface PostV1TelemetryIngestResponse'));
  assert.ok(ts.includes('export async function postV1TelemetryIngest('));
  assert.ok(ts.includes('url.searchParams.set("region", "us-west-2")'));
  assert.ok(ts.includes('const payload: Record<string, unknown> ='));
  assert.ok(ts.includes('return (await response.json()) as PostV1TelemetryIngestResponse;'));

  const go = generateApiSnippet(POST_ENDPOINT, 'go', overrides);
  assert.ok(go.includes('package main'));
  assert.ok(go.includes('http.NewRequest("POST"'));
  assert.ok(go.includes('q.Set("region", "us-west-2")'));
  assert.ok(go.includes('bytes.NewReader(payload)'));

  const js = generateApiSnippet(POST_ENDPOINT, 'javascript', overrides);
  assert.ok(js.includes('await fetch(url,'));
  assert.ok(js.includes('url.searchParams.set("region", "us-west-2")'));
});

test('generateApiSnippet handles mTLS GET endpoints without Bearer token header across TypeScript, Python, Go, and cURL', () => {
  const curl = generateApiSnippet(MTLS_GET_ENDPOINT, 'curl');
  assert.ok(curl.includes('curl -X GET'));
  assert.ok(curl.includes('--cert client.crt'));
  assert.ok(!curl.includes('Authorization'));

  const ts = generateApiSnippet(MTLS_GET_ENDPOINT, 'typescript');
  assert.ok(ts.includes('export async function getInternalRingbufferMetrics(): Promise<GetInternalRingbufferMetricsResponse>'));
  assert.ok(!ts.includes('Authorization'));

  const python = generateApiSnippet(MTLS_GET_ENDPOINT, 'python');
  assert.ok(python.includes('cert=("client.crt", "client.key")'));
  assert.ok(python.includes('requests.get('));

  const go = generateApiSnippet(MTLS_GET_ENDPOINT, 'go');
  assert.ok(go.includes('http.NewRequest("GET", endpoint, nil)'));
  assert.ok(!go.includes('os.Getenv("DOCATLAS_API_TOKEN")'));
});
