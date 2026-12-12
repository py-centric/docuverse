import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_API_ENDPOINTS, INITIAL_PROJECTS } from '../data/portalData';
import {
  GRAPH_API_OPERATIONS,
  GRAPH_API_TYPES,
  buildGraphApiSdl,
  buildOpenApiDocument,
  executeGraphApiQuery,
  formatOpenApiAsYaml,
} from './apiSpecBuilders';

test('buildOpenApiDocument constructs a complete OpenAPI 3.1.0 spec from portal endpoints', () => {
  const doc = buildOpenApiDocument(INITIAL_API_ENDPOINTS, INITIAL_PROJECTS);

  assert.equal(doc.openapi, '3.1.0');
  assert.ok(doc.servers.length >= 2);
  assert.ok(doc.paths['/v1/telemetry/ingest']?.post);
  assert.ok(doc.paths['/v1/routes/active']?.get);
  assert.ok(doc.components.securitySchemes.bearerAuth);
  assert.ok(doc.components.securitySchemes.spiffeMtls);
  assert.ok(doc.components.schemas.ApiErrorEnvelope);

  const yaml = formatOpenApiAsYaml(doc);
  assert.ok(yaml.includes('openapi: "3.1.0"') || yaml.includes('openapi: 3.1.0'));
  assert.ok(yaml.includes('/v1/telemetry/ingest'));
});

test('buildGraphApiSdl includes Query, Mutation, Subscription, and federated object types', () => {
  const sdl = buildGraphApiSdl();
  assert.ok(GRAPH_API_OPERATIONS.length >= 5);
  assert.ok(GRAPH_API_TYPES.length >= 8);
  assert.ok(sdl.includes('type Query {'));
  assert.ok(sdl.includes('type Mutation {'));
  assert.ok(sdl.includes('type Subscription {'));
  assert.ok(sdl.includes('type MeshCluster {'));
  assert.ok(sdl.includes('enum ZoneState {'));
});

test('executeGraphApiQuery validates variables and executes federated queries and mutations', () => {
  const badVars = executeGraphApiQuery('query { meshCluster(clusterId: "x") { id } }', '{bad');
  assert.equal(badVars.ok, false);
  assert.ok(badVars.validationError?.includes('Invalid Variables JSON'));

  const shardOp = GRAPH_API_OPERATIONS.find((o) => o.name === 'ringBufferMetrics')!;
  const shardRes = executeGraphApiQuery(shardOp.sampleQuery, JSON.stringify({ shard: 4 }));
  assert.equal(shardRes.ok, true);
  assert.equal((shardRes.response.data?.ringBufferMetrics as { shard: number }).shard, 4);
  assert.deepEqual(shardRes.response.extensions.federatedServices, ['helios-runtime']);

  const rollbackOp = GRAPH_API_OPERATIONS.find((o) => o.name === 'triggerRollback')!;
  const rollbackRes = executeGraphApiQuery(
    rollbackOp.sampleQuery,
    JSON.stringify({ input: { projectId: 'pypulse-sdk', targetReleaseId: 'dep-777', reason: 'test' } })
  );
  assert.equal(rollbackRes.ok, true);
  const payload = rollbackRes.response.data?.triggerRollback as {
    projectId: string;
    activeReleaseId: string;
  };
  assert.equal(payload.projectId, 'pypulse-sdk');
  assert.equal(payload.activeReleaseId, 'dep-777');
});
