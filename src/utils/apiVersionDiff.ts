import type { ApiEndpoint, ProjectRepo } from '../types/docs';

export interface ApiVersionParamContract {
  name: string;
  in: 'path' | 'query' | 'header' | 'body';
  type: string;
  required: boolean;
  deprecated?: boolean;
  deprecatedReason?: string;
  replacedBy?: string;
  sunsetDate?: string;
  description: string;
}

export interface ApiSchemaFieldContract {
  location: 'request' | 'response';
  path: string;
  type: string;
  required: boolean;
  deprecated?: boolean;
  deprecatedReason?: string;
  replacedBy?: string;
  sunsetDate?: string;
  description: string;
}

export interface ApiVersionEndpointContract {
  endpointKey: string; // e.g. "POST /v1/telemetry/ingest"
  linkedEndpointId?: string;
  method: ApiEndpoint['method'];
  path: string;
  projectId: string;
  projectName: string;
  summary: string;
  auth: string;
  deprecated?: boolean;
  deprecationNotice?: string;
  sunsetDate?: string;
  replacedByEndpoint?: string;
  params: ApiVersionParamContract[];
  fields: ApiSchemaFieldContract[];
}

export interface ApiVersionSnapshot {
  version: string;
  releasedAt: string;
  status: 'deprecated' | 'supported' | 'latest' | 'preview';
  headline: string;
  endpoints: ApiVersionEndpointContract[];
}

export type ApiDiffCategory = 'breaking' | 'deprecated' | 'added' | 'changed';

export type ApiDiffKind =
  | 'endpoint-removed'
  | 'endpoint-added'
  | 'endpoint-deprecated'
  | 'auth-breaking'
  | 'param-required-added'
  | 'param-removed'
  | 'param-type-changed'
  | 'param-deprecated'
  | 'field-removed'
  | 'field-type-changed'
  | 'field-deprecated'
  | 'field-added';

export interface ApiDiffEntry {
  id: string;
  category: ApiDiffCategory;
  kind: ApiDiffKind;
  method: ApiEndpoint['method'];
  path: string;
  projectId: string;
  projectName: string;
  linkedEndpointId?: string;
  fieldPath?: string;
  title: string;
  beforeValue?: string;
  afterValue?: string;
  migrationHint: string;
  sunsetDate?: string;
}

export interface ApiVersionDiffSummary {
  total: number;
  breakingCount: number;
  deprecatedCount: number;
  addedEndpointsCount: number;
  changedCount: number;
}

export interface ApiVersionDiffReport {
  fromVersion: string;
  toVersion: string;
  direction: 'upgrade' | 'downgrade' | 'same';
  summary: ApiVersionDiffSummary;
  changes: ApiDiffEntry[];
}

const VERSION_ORDER = ['v1.0.4', 'v1.1.1', 'v1.2.0', 'v2.0.0-rc1'];

/**
 * Multi-version API contract catalog reflecting DocAtlas's platform evolution
 * from v1.0.4 through v1.1.1, v1.2.0 (latest), and v2.0.0-rc1 (preview).
 */
export const API_VERSION_CATALOG: ApiVersionSnapshot[] = [
  {
    version: 'v1.0.4',
    releasedAt: '2026-06-14',
    status: 'deprecated',
    headline: 'Initial static weighted routing & unbatched telemetry ingestion.',
    endpoints: [
      {
        endpointKey: 'POST /v1/telemetry/ingest',
        linkedEndpointId: 'ep-ingest-telemetry',
        method: 'POST',
        path: '/v1/telemetry/ingest',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Ingest raw latency metric samples',
        auth: 'API Key (X-Nexus-Key)',
        params: [
          {
            name: 'legacy_region_code',
            in: 'query',
            type: 'string',
            required: false,
            description: 'Short numeric region code.',
          },
        ],
        fields: [
          {
            location: 'request',
            path: 'service',
            type: 'string',
            required: true,
            description: 'Service identifier.',
          },
          {
            location: 'request',
            path: 'latency_ms',
            type: 'integer',
            required: true,
            description: 'Single raw latency sample in milliseconds.',
          },
          {
            location: 'response',
            path: 'accepted',
            type: 'boolean',
            required: true,
            description: 'Acceptance status.',
          },
          {
            location: 'response',
            path: 'routedTo',
            type: 'string',
            required: true,
            description: 'Control plane node identifier.',
          },
        ],
      },
      {
        endpointKey: 'GET /v1/routes/static',
        linkedEndpointId: 'ep-routes-v111',
        method: 'GET',
        path: '/v1/routes/static',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Fetch static fallback pool table',
        auth: 'HS256 Token',
        params: [
          {
            name: 'cluster',
            in: 'query',
            type: 'string',
            required: true,
            description: 'Cluster identifier.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'revision',
            type: 'integer',
            required: true,
            description: 'Monotonic routing table revision.',
          },
          {
            location: 'response',
            path: 'static_fallback',
            type: 'object',
            required: true,
            description: 'Primary and secondary static pool mapping.',
          },
          {
            location: 'response',
            path: 'zones[].weight',
            type: 'integer',
            required: true,
            description: 'Static integer weight (0-100).',
          },
        ],
      },
    ],
  },
  {
    version: 'v1.1.1',
    releasedAt: '2026-09-18',
    status: 'supported',
    headline: 'Batched HDR histograms, deprecated static routing, and early canary inspection.',
    endpoints: [
      {
        endpointKey: 'POST /v1/telemetry/ingest',
        linkedEndpointId: 'ep-ingest-telemetry',
        method: 'POST',
        path: '/v1/telemetry/ingest',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Ingest batched latency histograms',
        auth: 'API Key (X-Nexus-Key)',
        params: [
          {
            name: 'legacy_region_code',
            in: 'query',
            type: 'string',
            required: false,
            description: 'Short numeric region code.',
          },
          {
            name: 'region',
            in: 'query',
            type: 'string',
            required: false,
            description: 'ISO cloud region slug (e.g. eu-west-2).',
          },
        ],
        fields: [
          {
            location: 'request',
            path: 'service',
            type: 'string',
            required: true,
            description: 'Service identifier.',
          },
          {
            location: 'request',
            path: 'window_ms',
            type: 'integer',
            required: true,
            description: 'Histogram aggregation window.',
          },
          {
            location: 'request',
            path: 'samples',
            type: 'array<HistogramSample>',
            required: true,
            description: 'Batched HDR latency histogram records.',
          },
          {
            location: 'response',
            path: 'accepted',
            type: 'boolean',
            required: true,
            description: 'Acceptance status.',
          },
          {
            location: 'response',
            path: 'batchId',
            type: 'string',
            required: true,
            description: 'Ingested batch identifier.',
          },
          {
            location: 'response',
            path: 'routedTo',
            type: 'string',
            required: true,
            description: 'Target control plane release tag.',
          },
        ],
      },
      {
        endpointKey: 'GET /v1/routes/static',
        linkedEndpointId: 'ep-routes-v111',
        method: 'GET',
        path: '/v1/routes/static',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Fetch static fallback pool table',
        auth: 'HS256 Token',
        deprecated: true,
        deprecationNotice: 'Replaced by adaptive EWMA consistent-hash routing in v1.2.0.',
        replacedByEndpoint: 'GET /v1/routes/active',
        sunsetDate: '2026-11-28',
        params: [
          {
            name: 'cluster',
            in: 'query',
            type: 'string',
            required: true,
            description: 'Cluster identifier.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'revision',
            type: 'integer',
            required: true,
            description: 'Monotonic routing table revision.',
          },
          {
            location: 'response',
            path: 'static_fallback',
            type: 'object',
            required: true,
            deprecated: true,
            deprecatedReason: 'Replaced by failover_budget.max_error_ratio in v1.2.0.',
            replacedBy: 'failover_budget.max_error_ratio',
            sunsetDate: '2026-11-28',
            description: 'Legacy static fallback pool object.',
          },
          {
            location: 'response',
            path: 'zones[].weight',
            type: 'integer',
            required: true,
            description: 'Static integer weight (0-100).',
          },
        ],
      },
      {
        endpointKey: 'GET /internal/ringbuffer/metrics',
        linkedEndpointId: 'ep-helios-stats',
        method: 'GET',
        path: '/internal/ringbuffer/metrics',
        projectId: 'helios-runtime',
        projectName: 'Helios Runtime',
        summary: 'Read ring buffer watermark telemetry',
        auth: 'mTLS SPIFFE',
        params: [
          {
            name: 'shard',
            in: 'query',
            type: 'u16',
            required: false,
            description: 'Worker thread shard index.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'capacity',
            type: 'integer',
            required: true,
            description: 'Ring buffer capacity in frames.',
          },
          {
            location: 'response',
            path: 'occupancy',
            type: 'integer',
            required: true,
            description: 'Current frame count.',
          },
        ],
      },
    ],
  },
  {
    version: 'v1.2.0',
    releasedAt: '2026-11-28',
    status: 'latest',
    headline: 'Adaptive EWMA routing, JWT scopes, idempotent telemetry ingest, and atomic rollbacks.',
    endpoints: [
      {
        endpointKey: 'POST /v1/telemetry/ingest',
        linkedEndpointId: 'ep-ingest-telemetry',
        method: 'POST',
        path: '/v1/telemetry/ingest',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Ingest batched latency histograms',
        auth: 'Bearer JWT (telemetry:write)',
        params: [
          {
            name: 'X-Idempotency-Key',
            in: 'header',
            type: 'uuid',
            required: true,
            description: 'Deduplication key for safe retries.',
          },
          {
            name: 'region',
            in: 'query',
            type: 'string',
            required: false,
            description: 'Originating edge zone.',
          },
          {
            name: 'legacy_region_code',
            in: 'query',
            type: 'string',
            required: false,
            deprecated: true,
            deprecatedReason: 'Numeric region codes are superseded by cloud region slugs.',
            replacedBy: 'region',
            sunsetDate: '2027-03-01',
            description: 'Deprecated numeric region code.',
          },
        ],
        fields: [
          {
            location: 'request',
            path: 'service',
            type: 'string',
            required: true,
            description: 'Service identifier.',
          },
          {
            location: 'request',
            path: 'window_ms',
            type: 'integer',
            required: true,
            description: 'Histogram aggregation window.',
          },
          {
            location: 'request',
            path: 'samples',
            type: 'array<HistogramSample>',
            required: true,
            description: 'Batched HDR latency histogram records.',
          },
          {
            location: 'response',
            path: 'accepted',
            type: 'boolean',
            required: true,
            description: 'Acceptance status.',
          },
          {
            location: 'response',
            path: 'batchId',
            type: 'string',
            required: true,
            description: 'Ingested batch identifier.',
          },
          {
            location: 'response',
            path: 'routedTo',
            type: 'string',
            required: true,
            deprecated: true,
            deprecatedReason: 'Flat cluster string replaced by structured routingTarget object.',
            replacedBy: 'routingTarget.clusterId',
            sunsetDate: '2027-06-01',
            description: 'Target control plane release tag.',
          },
          {
            location: 'response',
            path: 'ingestedSamples',
            type: 'integer',
            required: true,
            description: 'Count of accepted histogram samples.',
          },
        ],
      },
      {
        endpointKey: 'GET /v1/routes/active',
        linkedEndpointId: 'ep-routes-active',
        method: 'GET',
        path: '/v1/routes/active',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Inspect active EWMA mesh routes',
        auth: 'Bearer JWT (mesh:read)',
        params: [
          {
            name: 'cluster',
            in: 'query',
            type: 'string',
            required: true,
            description: 'Cluster identifier.',
          },
          {
            name: 'include_draining',
            in: 'query',
            type: 'boolean',
            required: false,
            description: 'Include draining zones.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'revision',
            type: 'integer',
            required: true,
            description: 'Monotonic routing epoch.',
          },
          {
            location: 'response',
            path: 'policy',
            type: 'string',
            required: true,
            description: 'Active routing policy (ewma-consistent-hash).',
          },
          {
            location: 'response',
            path: 'zones[].weight',
            type: 'number (float 0.0-1.0)',
            required: true,
            description: 'Normalized EWMA traffic weight.',
          },
          {
            location: 'response',
            path: 'zones[].p99Ms',
            type: 'number',
            required: true,
            description: 'Trailing p99 zone latency in milliseconds.',
          },
        ],
      },
      {
        endpointKey: 'GET /internal/ringbuffer/metrics',
        linkedEndpointId: 'ep-helios-stats',
        method: 'GET',
        path: '/internal/ringbuffer/metrics',
        projectId: 'helios-runtime',
        projectName: 'Helios Runtime',
        summary: 'Read zero-copy ring buffer watermark',
        auth: 'mTLS SPIFFE',
        params: [
          {
            name: 'shard',
            in: 'query',
            type: 'u16',
            required: false,
            description: 'Worker thread shard index.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'capacity',
            type: 'integer',
            required: true,
            description: 'Ring buffer capacity in frames.',
          },
          {
            location: 'response',
            path: 'occupancy',
            type: 'integer',
            required: true,
            deprecated: true,
            deprecatedReason: 'Raw integer count will be superseded by normalized utilizationRatio.',
            replacedBy: 'utilizationRatio',
            sunsetDate: '2027-04-15',
            description: 'Current frame count.',
          },
          {
            location: 'response',
            path: 'simdBatchEnabled',
            type: 'boolean',
            required: true,
            description: 'Indicates AVX2/NEON batch dispatch acceleration.',
          },
          {
            location: 'response',
            path: 'walCommitLsn',
            type: 'uint64',
            required: true,
            description: 'Latest group-committed WAL log sequence number.',
          },
        ],
      },
      {
        endpointKey: 'POST /v1/deployments/{projectId}/rollback',
        linkedEndpointId: 'ep-deployments-rollback',
        method: 'POST',
        path: '/v1/deployments/{projectId}/rollback',
        projectId: 'aether-core',
        projectName: 'Aether Core',
        summary: 'Execute atomic documentation rollback',
        auth: 'Bearer JWT (deploy:admin)',
        params: [
          {
            name: 'projectId',
            in: 'path',
            type: 'string',
            required: true,
            description: 'Repository identifier.',
          },
          {
            name: 'targetReleaseId',
            in: 'body',
            type: 'string',
            required: false,
            description: 'Optional specific healthy artifact ID.',
          },
        ],
        fields: [
          {
            location: 'request',
            path: 'targetReleaseId',
            type: 'string',
            required: false,
            description: 'Specific verified artifact ID.',
          },
          {
            location: 'request',
            path: 'reason',
            type: 'string',
            required: false,
            description: 'Audit reason for rollback execution.',
          },
          {
            location: 'response',
            path: 'rolledBack',
            type: 'boolean',
            required: true,
            description: 'Whether symlink cutover succeeded.',
          },
          {
            location: 'response',
            path: 'swapDurationMs',
            type: 'integer',
            required: true,
            description: 'Atomic swap latency in milliseconds.',
          },
        ],
      },
    ],
  },
  {
    version: 'v2.0.0-rc1',
    releasedAt: '2027-01-15',
    status: 'preview',
    headline: 'Removes v1 deprecated fields, adds multi-region quorum snapshots and GraphQL subscriptions.',
    endpoints: [
      {
        endpointKey: 'POST /v1/telemetry/ingest',
        linkedEndpointId: 'ep-ingest-telemetry',
        method: 'POST',
        path: '/v1/telemetry/ingest',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Ingest batched latency histograms',
        auth: 'Bearer JWT (telemetry:write)',
        params: [
          {
            name: 'X-Idempotency-Key',
            in: 'header',
            type: 'uuid',
            required: true,
            description: 'Deduplication key for safe retries.',
          },
          {
            name: 'region',
            in: 'query',
            type: 'string',
            required: true,
            description: 'Required originating edge zone slug.',
          },
        ],
        fields: [
          {
            location: 'request',
            path: 'service',
            type: 'string',
            required: true,
            description: 'Service identifier.',
          },
          {
            location: 'request',
            path: 'window_ms',
            type: 'integer',
            required: true,
            description: 'Histogram aggregation window.',
          },
          {
            location: 'request',
            path: 'samples',
            type: 'array<HistogramSampleV2>',
            required: true,
            description: 'Signed HDR histogram payloads with exemplar trace IDs.',
          },
          {
            location: 'response',
            path: 'accepted',
            type: 'boolean',
            required: true,
            description: 'Acceptance status.',
          },
          {
            location: 'response',
            path: 'batchId',
            type: 'string',
            required: true,
            description: 'Ingested batch identifier.',
          },
          {
            location: 'response',
            path: 'routingTarget.clusterId',
            type: 'string',
            required: true,
            description: 'Structured target cluster identifier.',
          },
          {
            location: 'response',
            path: 'ingestedSamples',
            type: 'integer',
            required: true,
            description: 'Count of accepted histogram samples.',
          },
        ],
      },
      {
        endpointKey: 'GET /v1/routes/active',
        linkedEndpointId: 'ep-routes-active',
        method: 'GET',
        path: '/v1/routes/active',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Inspect active EWMA mesh routes',
        auth: 'Bearer JWT (mesh:read)',
        params: [
          {
            name: 'cluster',
            in: 'query',
            type: 'string',
            required: true,
            description: 'Cluster identifier.',
          },
          {
            name: 'include_draining',
            in: 'query',
            type: 'boolean',
            required: false,
            description: 'Include draining zones.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'revision',
            type: 'string (ULID)',
            required: true,
            description: 'Lexicographically sortable epoch ULID.',
          },
          {
            location: 'response',
            path: 'policy',
            type: 'string',
            required: true,
            description: 'Active routing policy.',
          },
          {
            location: 'response',
            path: 'zones[].weight',
            type: 'number (float 0.0-1.0)',
            required: true,
            description: 'Normalized EWMA traffic weight.',
          },
          {
            location: 'response',
            path: 'zones[].p99Ms',
            type: 'number',
            required: true,
            description: 'Trailing p99 zone latency in milliseconds.',
          },
        ],
      },
      {
        endpointKey: 'GET /internal/ringbuffer/metrics',
        linkedEndpointId: 'ep-helios-stats',
        method: 'GET',
        path: '/internal/ringbuffer/metrics',
        projectId: 'helios-runtime',
        projectName: 'Helios Runtime',
        summary: 'Read zero-copy ring buffer watermark',
        auth: 'mTLS SPIFFE',
        params: [
          {
            name: 'shard',
            in: 'query',
            type: 'u16',
            required: false,
            description: 'Worker thread shard index.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'capacity',
            type: 'integer',
            required: true,
            description: 'Ring buffer capacity in frames.',
          },
          {
            location: 'response',
            path: 'utilizationRatio',
            type: 'number (float 0.0-1.0)',
            required: true,
            description: 'Normalized ring buffer utilization ratio.',
          },
          {
            location: 'response',
            path: 'simdBatchEnabled',
            type: 'boolean',
            required: true,
            description: 'Indicates AVX2/NEON batch dispatch acceleration.',
          },
          {
            location: 'response',
            path: 'walCommitLsn',
            type: 'uint64',
            required: true,
            description: 'Latest group-committed WAL log sequence number.',
          },
        ],
      },
      {
        endpointKey: 'POST /v1/deployments/{projectId}/rollback',
        linkedEndpointId: 'ep-deployments-rollback',
        method: 'POST',
        path: '/v1/deployments/{projectId}/rollback',
        projectId: 'aether-core',
        projectName: 'Aether Core',
        summary: 'Execute atomic documentation rollback',
        auth: 'Bearer JWT (deploy:admin)',
        deprecated: true,
        deprecationNotice: 'Use POST /v2/deployments/{projectId}/cutover with mode="rollback".',
        replacedByEndpoint: 'POST /v2/deployments/{projectId}/cutover',
        sunsetDate: '2027-09-01',
        params: [
          {
            name: 'projectId',
            in: 'path',
            type: 'string',
            required: true,
            description: 'Repository identifier.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'rolledBack',
            type: 'boolean',
            required: true,
            description: 'Whether symlink cutover succeeded.',
          },
          {
            location: 'response',
            path: 'swapDurationMs',
            type: 'integer',
            required: true,
            description: 'Atomic swap latency in milliseconds.',
          },
        ],
      },
      {
        endpointKey: 'POST /v2/deployments/{projectId}/cutover',
        method: 'POST',
        path: '/v2/deployments/{projectId}/cutover',
        projectId: 'aether-core',
        projectName: 'Aether Core',
        summary: 'Execute multi-region quorum deployment cutover or rollback',
        auth: 'Bearer JWT (deploy:admin)',
        params: [
          {
            name: 'projectId',
            in: 'path',
            type: 'string',
            required: true,
            description: 'Repository identifier.',
          },
          {
            name: 'X-Idempotency-Key',
            in: 'header',
            type: 'uuid',
            required: true,
            description: 'Safe retry key for quorum cutover.',
          },
        ],
        fields: [
          {
            location: 'request',
            path: 'mode',
            type: '"promote" | "rollback"',
            required: true,
            description: 'Cutover direction.',
          },
          {
            location: 'response',
            path: 'quorumAcks',
            type: 'integer',
            required: true,
            description: 'Number of edge PoPs confirming epoch swap.',
          },
        ],
      },
      {
        endpointKey: 'GET /v2/mesh/quorum/health',
        method: 'GET',
        path: '/v2/mesh/quorum/health',
        projectId: 'nexus-gateway',
        projectName: 'Nexus Gateway',
        summary: 'Inspect cross-region Ed25519 quorum attestation status',
        auth: 'Bearer JWT (mesh:read)',
        params: [
          {
            name: 'cluster',
            in: 'query',
            type: 'string',
            required: true,
            description: 'Cluster identifier.',
          },
        ],
        fields: [
          {
            location: 'response',
            path: 'healthyPopRatio',
            type: 'number',
            required: true,
            description: 'Fraction of PoPs synced within two epochs.',
          },
        ],
      },
    ],
  },
];

/**
 * Merges any newly auto-generated live endpoints into the version catalog
 * so comparisons reflect both canonical releases and newly imported specs.
 */
export function buildApiVersionSnapshots(
  liveEndpoints: ApiEndpoint[],
  projects: ProjectRepo[]
): ApiVersionSnapshot[] {
  const projectNameById = new Map(projects.map((p) => [p.id, p.name]));
  const snapshots: ApiVersionSnapshot[] = API_VERSION_CATALOG.map((snap) => ({
    ...snap,
    endpoints: snap.endpoints.map((ep) => ({
      ...ep,
      params: [...ep.params],
      fields: [...ep.fields],
    })),
  }));

  for (const ep of liveEndpoints) {
    const key = `${ep.method} ${ep.path}`;
    const targetSnap = snapshots.find((s) => s.version === ep.version);
    if (!targetSnap) continue;
    if (targetSnap.endpoints.some((existing) => existing.endpointKey === key)) continue;

    targetSnap.endpoints.push({
      endpointKey: key,
      linkedEndpointId: ep.id,
      method: ep.method,
      path: ep.path,
      projectId: ep.projectId,
      projectName: projectNameById.get(ep.projectId) ?? ep.projectId,
      summary: ep.summary,
      auth: ep.auth,
      deprecated: ep.deprecated,
      params: ep.params.map((p) => ({
        name: p.name,
        in: p.in,
        type: p.type,
        required: p.required,
        description: p.description,
      })),
      fields: [],
    });
  }

  return snapshots;
}

/**
 * Computes a structured semantic API diff between `fromVersion` and `toVersion`,
 * categorizing breaking changes, newly deprecated fields/endpoints, added endpoints,
 * and non-breaking schema evolutions.
 */
export function computeApiVersionDiff(
  fromVersion: string,
  toVersion: string,
  snapshots: ApiVersionSnapshot[] = API_VERSION_CATALOG
): ApiVersionDiffReport {
  const fromSnap = snapshots.find((s) => s.version === fromVersion);
  const toSnap = snapshots.find((s) => s.version === toVersion);

  const fromIdx = VERSION_ORDER.indexOf(fromVersion);
  const toIdx = VERSION_ORDER.indexOf(toVersion);
  const direction: ApiVersionDiffReport['direction'] =
    fromVersion === toVersion
      ? 'same'
      : fromIdx !== -1 && toIdx !== -1 && toIdx < fromIdx
      ? 'downgrade'
      : 'upgrade';

  if (!fromSnap || !toSnap || fromVersion === toVersion) {
    return {
      fromVersion,
      toVersion,
      direction,
      summary: {
        total: 0,
        breakingCount: 0,
        deprecatedCount: 0,
        addedEndpointsCount: 0,
        changedCount: 0,
      },
      changes: [],
    };
  }

  const fromMap = new Map(fromSnap.endpoints.map((ep) => [ep.endpointKey, ep]));
  const toMap = new Map(toSnap.endpoints.map((ep) => [ep.endpointKey, ep]));
  const changes: ApiDiffEntry[] = [];
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  // 1. Removed endpoints (Breaking)
  for (const [key, oldEp] of fromMap.entries()) {
    if (!toMap.has(key)) {
      changes.push({
        id: nextId('brk-ep'),
        category: 'breaking',
        kind: 'endpoint-removed',
        method: oldEp.method,
        path: oldEp.path,
        projectId: oldEp.projectId,
        projectName: oldEp.projectName,
        linkedEndpointId: oldEp.linkedEndpointId,
        title: `Removed endpoint ${oldEp.method} ${oldEp.path}`,
        beforeValue: `${oldEp.method} ${oldEp.path} (${oldEp.summary})`,
        afterValue: oldEp.replacedByEndpoint
          ? `Removed -- replaced by ${oldEp.replacedByEndpoint}`
          : 'Removed in target version',
        migrationHint: oldEp.replacedByEndpoint
          ? `Migrate clients from ${oldEp.method} ${oldEp.path} to ${oldEp.replacedByEndpoint} before upgrading.`
          : `Remove client calls to ${oldEp.method} ${oldEp.path} or pin to ${fromVersion}.`,
      });
    }
  }

  // 2. Added endpoints (Added)
  for (const [key, newEp] of toMap.entries()) {
    if (!fromMap.has(key)) {
      changes.push({
        id: nextId('add-ep'),
        category: 'added',
        kind: 'endpoint-added',
        method: newEp.method,
        path: newEp.path,
        projectId: newEp.projectId,
        projectName: newEp.projectName,
        linkedEndpointId: newEp.linkedEndpointId,
        title: `Added endpoint ${newEp.method} ${newEp.path}`,
        beforeValue: `Not available in ${fromVersion}`,
        afterValue: `${newEp.summary} · Auth: ${newEp.auth}`,
        migrationHint: `New capability available in ${toVersion}. Requires ${newEp.auth}.`,
      });
    }
  }

  // 3. Shared endpoints: compare auth, deprecation, parameters, and schema fields
  for (const [key, oldEp] of fromMap.entries()) {
    const newEp = toMap.get(key);
    if (!newEp) continue;

    // 3a. Authentication contract change (Breaking)
    if (oldEp.auth !== newEp.auth) {
      changes.push({
        id: nextId('brk-auth'),
        category: 'breaking',
        kind: 'auth-breaking',
        method: newEp.method,
        path: newEp.path,
        projectId: newEp.projectId,
        projectName: newEp.projectName,
        linkedEndpointId: newEp.linkedEndpointId,
        fieldPath: 'Authorization',
        title: `Authentication scheme changed on ${newEp.method} ${newEp.path}`,
        beforeValue: oldEp.auth,
        afterValue: newEp.auth,
        migrationHint: `Update client credentials from "${oldEp.auth}" to "${newEp.auth}".`,
      });
    }

    // 3b. Endpoint newly marked deprecated
    if (!oldEp.deprecated && newEp.deprecated) {
      changes.push({
        id: nextId('dep-ep'),
        category: 'deprecated',
        kind: 'endpoint-deprecated',
        method: newEp.method,
        path: newEp.path,
        projectId: newEp.projectId,
        projectName: newEp.projectName,
        linkedEndpointId: newEp.linkedEndpointId,
        title: `Deprecated endpoint ${newEp.method} ${newEp.path}`,
        beforeValue: 'Active endpoint',
        afterValue: newEp.replacedByEndpoint
          ? `Deprecated -- use ${newEp.replacedByEndpoint}`
          : 'Deprecated',
        migrationHint:
          newEp.deprecationNotice ??
          `Plan migration off ${newEp.method} ${newEp.path} before sunset.`,
        sunsetDate: newEp.sunsetDate,
      });
    }

    // 3c. Parameters comparison
    const oldParams = new Map(oldEp.params.map((p) => [`${p.in}:${p.name}`, p]));
    const newParams = new Map(newEp.params.map((p) => [`${p.in}:${p.name}`, p]));

    for (const [pKey, newP] of newParams.entries()) {
      const oldP = oldParams.get(pKey);
      if (!oldP) {
        if (newP.required) {
          changes.push({
            id: nextId('brk-param'),
            category: 'breaking',
            kind: 'param-required-added',
            method: newEp.method,
            path: newEp.path,
            projectId: newEp.projectId,
            projectName: newEp.projectName,
            linkedEndpointId: newEp.linkedEndpointId,
            fieldPath: `${newP.in}.${newP.name}`,
            title: `New required ${newP.in} parameter "${newP.name}"`,
            beforeValue: 'Not required / absent',
            afterValue: `${newP.name} (${newP.type}, required in ${newP.in})`,
            migrationHint: `Ensure every request sends "${newP.name}" (${newP.type}) in ${newP.in}.`,
          });
        } else {
          changes.push({
            id: nextId('chg-param'),
            category: 'changed',
            kind: 'field-added',
            method: newEp.method,
            path: newEp.path,
            projectId: newEp.projectId,
            projectName: newEp.projectName,
            linkedEndpointId: newEp.linkedEndpointId,
            fieldPath: `${newP.in}.${newP.name}`,
            title: `Added optional ${newP.in} parameter "${newP.name}"`,
            beforeValue: 'Absent',
            afterValue: `${newP.name} (${newP.type}, optional)`,
            migrationHint: newP.description,
          });
        }
      } else {
        if (!oldP.required && newP.required) {
          changes.push({
            id: nextId('brk-param-req'),
            category: 'breaking',
            kind: 'param-required-added',
            method: newEp.method,
            path: newEp.path,
            projectId: newEp.projectId,
            projectName: newEp.projectName,
            linkedEndpointId: newEp.linkedEndpointId,
            fieldPath: `${newP.in}.${newP.name}`,
            title: `Parameter "${newP.name}" became required`,
            beforeValue: `${newP.name} (${oldP.type}, optional)`,
            afterValue: `${newP.name} (${newP.type}, required)`,
            migrationHint: `Always populate "${newP.name}" in ${newP.in}; omitting it returns HTTP 400 in ${toVersion}.`,
          });
        }
        if (oldP.type !== newP.type) {
          changes.push({
            id: nextId('brk-param-type'),
            category: 'breaking',
            kind: 'param-type-changed',
            method: newEp.method,
            path: newEp.path,
            projectId: newEp.projectId,
            projectName: newEp.projectName,
            linkedEndpointId: newEp.linkedEndpointId,
            fieldPath: `${newP.in}.${newP.name}`,
            title: `Parameter "${newP.name}" type changed`,
            beforeValue: oldP.type,
            afterValue: newP.type,
            migrationHint: `Update serialization for "${newP.name}" from ${oldP.type} to ${newP.type}.`,
          });
        }
        if (!oldP.deprecated && newP.deprecated) {
          changes.push({
            id: nextId('dep-param'),
            category: 'deprecated',
            kind: 'param-deprecated',
            method: newEp.method,
            path: newEp.path,
            projectId: newEp.projectId,
            projectName: newEp.projectName,
            linkedEndpointId: newEp.linkedEndpointId,
            fieldPath: `${newP.in}.${newP.name}`,
            title: `Deprecated ${newP.in} parameter "${newP.name}"`,
            beforeValue: `Active (${oldP.type})`,
            afterValue: newP.replacedBy
              ? `Deprecated -- replace with "${newP.replacedBy}"`
              : 'Deprecated',
            migrationHint:
              newP.deprecatedReason ??
              `Replace "${newP.name}" with "${newP.replacedBy ?? 'the supported parameter'}".`,
            sunsetDate: newP.sunsetDate,
          });
        }
      }
    }

    for (const [pKey, oldP] of oldParams.entries()) {
      if (!newParams.has(pKey)) {
        changes.push({
          id: nextId('brk-param-rm'),
          category: 'breaking',
          kind: 'param-removed',
          method: newEp.method,
          path: newEp.path,
          projectId: newEp.projectId,
          projectName: newEp.projectName,
          linkedEndpointId: newEp.linkedEndpointId,
          fieldPath: `${oldP.in}.${oldP.name}`,
          title: `Removed ${oldP.in} parameter "${oldP.name}"`,
          beforeValue: `${oldP.name} (${oldP.type})`,
          afterValue: oldP.replacedBy
            ? `Removed -- use "${oldP.replacedBy}"`
            : 'Removed from contract',
          migrationHint: oldP.replacedBy
            ? `Switch requests from "${oldP.name}" to "${oldP.replacedBy}".`
            : `Stop passing "${oldP.name}" in ${oldP.in}.`,
        });
      }
    }

    // 3d. Request & Response schema fields comparison
    const oldFields = new Map(oldEp.fields.map((f) => [`${f.location}:${f.path}`, f]));
    const newFields = new Map(newEp.fields.map((f) => [`${f.location}:${f.path}`, f]));

    for (const [fKey, oldF] of oldFields.entries()) {
      const newF = newFields.get(fKey);
      if (!newF) {
        changes.push({
          id: nextId('brk-fld-rm'),
          category: 'breaking',
          kind: 'field-removed',
          method: newEp.method,
          path: newEp.path,
          projectId: newEp.projectId,
          projectName: newEp.projectName,
          linkedEndpointId: newEp.linkedEndpointId,
          fieldPath: `${oldF.location}.${oldF.path}`,
          title: `Removed ${oldF.location} field "${oldF.path}"`,
          beforeValue: `${oldF.path}: ${oldF.type}`,
          afterValue: oldF.replacedBy
            ? `Removed -- replaced by "${oldF.replacedBy}"`
            : 'Removed from schema',
          migrationHint: oldF.replacedBy
            ? `Update ${oldF.location} parsers to read/write "${oldF.replacedBy}" instead of "${oldF.path}".`
            : `Remove references to ${oldF.location} field "${oldF.path}".`,
        });
        continue;
      }

      if (oldF.type !== newF.type) {
        changes.push({
          id: nextId('brk-fld-type'),
          category: 'breaking',
          kind: 'field-type-changed',
          method: newEp.method,
          path: newEp.path,
          projectId: newEp.projectId,
          projectName: newEp.projectName,
          linkedEndpointId: newEp.linkedEndpointId,
          fieldPath: `${newF.location}.${newF.path}`,
          title: `Changed ${newF.location} field "${newF.path}" type`,
          beforeValue: oldF.type,
          afterValue: newF.type,
          migrationHint: `Update deserializers for "${newF.path}" to handle ${newF.type} instead of ${oldF.type}.`,
        });
      }

      if (!oldF.deprecated && newF.deprecated) {
        changes.push({
          id: nextId('dep-fld'),
          category: 'deprecated',
          kind: 'field-deprecated',
          method: newEp.method,
          path: newEp.path,
          projectId: newEp.projectId,
          projectName: newEp.projectName,
          linkedEndpointId: newEp.linkedEndpointId,
          fieldPath: `${newF.location}.${newF.path}`,
          title: `Deprecated ${newF.location} field "${newF.path}"`,
          beforeValue: `${oldF.path}: ${oldF.type} (active)`,
          afterValue: newF.replacedBy
            ? `Deprecated -- migrate to "${newF.replacedBy}"`
            : 'Deprecated',
          migrationHint:
            newF.deprecatedReason ??
            `Migrate off "${newF.path}" before ${newF.sunsetDate ?? 'the next major release'}.`,
          sunsetDate: newF.sunsetDate,
        });
      }
    }

    for (const [fKey, newF] of newFields.entries()) {
      if (!oldFields.has(fKey)) {
        const isBreakingReqField = newF.location === 'request' && newF.required;
        changes.push({
          id: nextId(isBreakingReqField ? 'brk-fld-add' : 'chg-fld-add'),
          category: isBreakingReqField ? 'breaking' : 'changed',
          kind: isBreakingReqField ? 'param-required-added' : 'field-added',
          method: newEp.method,
          path: newEp.path,
          projectId: newEp.projectId,
          projectName: newEp.projectName,
          linkedEndpointId: newEp.linkedEndpointId,
          fieldPath: `${newF.location}.${newF.path}`,
          title: isBreakingReqField
            ? `New required request field "${newF.path}"`
            : `Added ${newF.location} field "${newF.path}"`,
          beforeValue: 'Absent',
          afterValue: `${newF.path}: ${newF.type}`,
          migrationHint: isBreakingReqField
            ? `Populate required request field "${newF.path}" (${newF.type}) in all client payloads.`
            : newF.description,
        });
      }
    }
  }

  // Sort deterministically: breaking -> deprecated -> added -> changed
  const categoryRank: Record<ApiDiffCategory, number> = {
    breaking: 0,
    deprecated: 1,
    added: 2,
    changed: 3,
  };
  changes.sort((a, b) => categoryRank[a.category] - categoryRank[b.category]);

  const summary: ApiVersionDiffSummary = {
    total: changes.length,
    breakingCount: changes.filter((c) => c.category === 'breaking').length,
    deprecatedCount: changes.filter((c) => c.category === 'deprecated').length,
    addedEndpointsCount: changes.filter((c) => c.category === 'added').length,
    changedCount: changes.filter((c) => c.category === 'changed').length,
  };

  return {
    fromVersion,
    toVersion,
    direction,
    summary,
    changes,
  };
}

export function filterApiDiffEntries(
  changes: ApiDiffEntry[],
  filters: {
    category: 'all' | ApiDiffCategory;
    projectId: string;
    query: string;
  }
): ApiDiffEntry[] {
  const q = filters.query.trim().toLowerCase();
  return changes.filter((entry) => {
    if (filters.category !== 'all' && entry.category !== filters.category) return false;
    if (filters.projectId !== 'all' && entry.projectId !== filters.projectId) return false;
    if (!q) return true;
    return (
      entry.title.toLowerCase().includes(q) ||
      entry.path.toLowerCase().includes(q) ||
      entry.method.toLowerCase().includes(q) ||
      (entry.fieldPath?.toLowerCase().includes(q) ?? false) ||
      entry.migrationHint.toLowerCase().includes(q) ||
      entry.projectName.toLowerCase().includes(q)
    );
  });
}

export function formatApiDiffAsMarkdown(report: ApiVersionDiffReport): string {
  const lines: string[] = [
    `# API Version Diff: ${report.fromVersion} -> ${report.toVersion}`,
    '',
    `- **Breaking changes**: ${report.summary.breakingCount}`,
    `- **Deprecated fields & endpoints**: ${report.summary.deprecatedCount}`,
    `- **Added endpoints**: ${report.summary.addedEndpointsCount}`,
    `- **Other schema updates**: ${report.summary.changedCount}`,
    '',
  ];

  const sections: { key: ApiDiffCategory; title: string }[] = [
    { key: 'breaking', title: 'Breaking Changes' },
    { key: 'deprecated', title: 'Deprecated Fields & Endpoints' },
    { key: 'added', title: 'Added Endpoints' },
    { key: 'changed', title: 'Non-Breaking Additions & Changes' },
  ];

  for (const sec of sections) {
    const items = report.changes.filter((c) => c.category === sec.key);
    if (items.length === 0) continue;
    lines.push(`## ${sec.title} (${items.length})`);
    for (const item of items) {
      const fieldSuffix = item.fieldPath ? ` (\`${item.fieldPath}\`)` : '';
      lines.push(`- **${item.method} ${item.path}**${fieldSuffix}: ${item.title}`);
      if (item.beforeValue || item.afterValue) {
        lines.push(`  - Before: ${item.beforeValue ?? '--'} | After: ${item.afterValue ?? '--'}`);
      }
      lines.push(`  - Migration: ${item.migrationHint}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
