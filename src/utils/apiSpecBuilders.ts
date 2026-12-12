import type { ApiEndpoint, ProjectRepo } from '../types/docs';

export interface OpenApiOperationSpec {
  operationId: string;
  summary: string;
  description: string;
  tags: string[];
  deprecated?: boolean;
  security: Array<Record<string, string[]>>;
  parameters: Array<{
    name: string;
    in: 'path' | 'query' | 'header';
    required: boolean;
    description: string;
    schema: { type: string; example: string };
  }>;
  requestBody?: {
    required: boolean;
    content: {
      'application/json': {
        schema: Record<string, unknown>;
        example: unknown;
      };
    };
  };
  responses: Record<
    string,
    {
      description: string;
      content: {
        'application/json': {
          schema: Record<string, unknown>;
          example?: unknown;
        };
      };
    }
  >;
  'x-docatlas-endpoint-id': string;
  'x-docatlas-project': string;
  'x-docatlas-version': string;
}

export interface OpenApiDocument {
  openapi: '3.1.0';
  info: {
    title: string;
    version: string;
    summary: string;
    description: string;
    contact: { name: string; url: string };
  };
  servers: Array<{ url: string; description: string }>;
  tags: Array<{ name: string; description: string }>;
  paths: Record<string, Record<string, OpenApiOperationSpec>>;
  components: {
    securitySchemes: Record<string, Record<string, string>>;
    schemas: Record<string, Record<string, unknown>>;
  };
}

export interface GraphFieldSpec {
  name: string;
  type: string;
  description: string;
  args?: Array<{ name: string; type: string; defaultValue?: string }>;
  deprecated?: boolean;
}

export interface GraphTypeSpec {
  name: string;
  kind: 'OBJECT' | 'INPUT_OBJECT' | 'ENUM';
  projectId: string;
  description: string;
  fields?: GraphFieldSpec[];
  enumValues?: Array<{ name: string; description: string }>;
}

export interface GraphOperationSpec {
  id: string;
  name: string;
  kind: 'query' | 'mutation' | 'subscription';
  projectId: string;
  returnType: string;
  summary: string;
  description: string;
  args: Array<{ name: string; type: string; required: boolean; description: string }>;
  sampleQuery: string;
  sampleVariables: string;
}

export interface GraphQueryExecutionResult {
  ok: boolean;
  validationError?: string;
  operationName: string;
  latencyMs: number;
  complexityScore: number;
  executedAt: string;
  response: {
    data?: Record<string, unknown>;
    errors?: Array<{ message: string; extensions?: Record<string, unknown> }>;
    extensions: {
      tracingVersion: string;
      durationMs: number;
      federatedServices: string[];
    };
  };
  rawJson: string;
}

function inferJsonSchema(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) {
    return { type: 'null' };
  }
  if (Array.isArray(value)) {
    return {
      type: 'array',
      items: value.length > 0 ? inferJsonSchema(value[0]) : { type: 'string' },
    };
  }
  if (typeof value === 'object') {
    const props: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      props[k] = inferJsonSchema(v);
      required.push(k);
    }
    return {
      type: 'object',
      properties: props,
      required,
    };
  }
  if (typeof value === 'number') {
    return { type: Number.isInteger(value) ? 'integer' : 'number', example: value };
  }
  if (typeof value === 'boolean') {
    return { type: 'boolean', example: value };
  }
  return { type: 'string', example: value };
}

function safeJsonParse(raw?: string): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function toSchemaName(endpoint: ApiEndpoint, suffix: 'Request' | 'Response'): string {
  const base = endpoint.id
    .replace(/^ep-/, '')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return `${base || 'Endpoint'}${suffix}`;
}

/**
 * Dynamically builds a complete OpenAPI 3.1.0 document from the portal's live
 * API endpoints and repository catalog.
 */
export function buildOpenApiDocument(
  endpoints: ApiEndpoint[],
  projects: ProjectRepo[]
): OpenApiDocument {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const paths: Record<string, Record<string, OpenApiOperationSpec>> = {};
  const schemas: Record<string, Record<string, unknown>> = {
    ApiErrorEnvelope: {
      type: 'object',
      required: ['error'],
      properties: {
        error: {
          type: 'object',
          required: ['code', 'message', 'status'],
          properties: {
            code: { type: 'string', example: 'INVALID_REQUEST_PARAMETER' },
            message: { type: 'string', example: 'Validation failed for request parameter.' },
            status: { type: 'integer', example: 400 },
            retryable: { type: 'boolean', example: false },
          },
        },
      },
    },
  };

  const tagMap = new Map<string, string>();

  for (const ep of endpoints) {
    const project = projectMap.get(ep.projectId);
    const tagName = project?.name ?? ep.projectId;
    if (!tagMap.has(tagName)) {
      tagMap.set(
        tagName,
        project?.description ?? `Endpoints owned by ${tagName}.`
      );
    }

    const methodLower = ep.method.toLowerCase();
    if (!paths[ep.path]) {
      paths[ep.path] = {};
    }

    const parsedReq = safeJsonParse(ep.requestExample);
    const parsedRes = safeJsonParse(ep.responseExample);
    const resSchemaName = toSchemaName(ep, 'Response');
    schemas[resSchemaName] = inferJsonSchema(parsedRes);

    let requestBody: OpenApiOperationSpec['requestBody'];
    if (parsedReq !== undefined) {
      const reqSchemaName = toSchemaName(ep, 'Request');
      schemas[reqSchemaName] = inferJsonSchema(parsedReq);
      requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: `#/components/schemas/${reqSchemaName}` },
            example: parsedReq,
          },
        },
      };
    }

    const isMtls = ep.auth.toLowerCase().includes('mtls');
    const security: Array<Record<string, string[]>> = isMtls
      ? [{ spiffeMtls: [] }]
      : [{ bearerAuth: [] }];

    paths[ep.path][methodLower] = {
      operationId: ep.id.replace(/[^a-zA-Z0-9]+/g, '_'),
      summary: ep.summary,
      description: ep.description,
      tags: [tagName],
      ...(ep.deprecated ? { deprecated: true } : {}),
      security,
      parameters: ep.params
        .filter((p): p is typeof p & { in: 'path' | 'query' | 'header' } => p.in !== 'body')
        .map((p) => ({
          name: p.name,
          in: p.in,
          required: p.required,
          description: p.description,
          schema: { type: p.type, example: p.example },
        })),
      ...(requestBody ? { requestBody } : {}),
      responses: {
        [String(ep.responseStatus)]: {
          description: 'Successful response',
          content: {
            'application/json': {
              schema: { $ref: `#/components/schemas/${resSchemaName}` },
              example: parsedRes,
            },
          },
        },
        '400': {
          description: 'Invalid parameter or schema validation failure',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiErrorEnvelope' },
            },
          },
        },
        '500': {
          description: 'Upstream runtime fault',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiErrorEnvelope' },
            },
          },
        },
      },
      'x-docatlas-endpoint-id': ep.id,
      'x-docatlas-project': ep.projectId,
      'x-docatlas-version': ep.version,
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'DocAtlas Multi-Service Platform API',
      version: '1.2.0',
      summary: 'Unified OpenAPI 3.1 contract across Nexus Gateway, Aether Core, and Helios Runtime.',
      description:
        'Generated automatically from live repository documentation sources (OpenAPI 3.1, Zensical operations docs, and Cargo rustdoc route attributes).',
      contact: {
        name: 'DocAtlas Platform Engineering',
        url: 'https://docs.docatlas.dev',
      },
    },
    servers: [
      { url: 'https://api.docatlas.dev', description: 'Production Edge Gateway (Global Anycast)' },
      { url: 'https://staging-api.docatlas.dev', description: 'Staging Canary Cluster' },
    ],
    tags: Array.from(tagMap.entries()).map(([name, description]) => ({ name, description })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'Ed25519 JWT',
          description: 'Scoped JWT issued by Nexus Gateway token broker.',
        },
        spiffeMtls: {
          type: 'mutualTLS',
          description: 'SPIFFE X.509 workload identity certificate for internal Rust runtime endpoints.',
        },
      },
      schemas,
    },
  };
}

function serializeYamlValue(value: unknown, indent = 0): string {
  const pad = ' '.repeat(indent);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (
      value === '' ||
      /[:#{}[\],&*?|<>=!%@`"\n]/.test(value) ||
      /^(true|false|null|\d+(\.\d+)?)$/i.test(value)
    ) {
      return JSON.stringify(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item !== null && typeof item === 'object') {
          const nested = serializeYamlValue(item, indent + 2);
          return `${pad}- ${nested.trimStart()}`;
        }
        return `${pad}- ${serializeYamlValue(item, indent + 2)}`;
      })
      .join('\n');
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return '{}';
  return entries
    .map(([k, v]) => {
      const safeKey = /[:\s/{}]/.test(k) ? JSON.stringify(k) : k;
      if (v !== null && typeof v === 'object' && (!Array.isArray(v) || v.length > 0) && Object.keys(v).length > 0) {
        return `${pad}${safeKey}:\n${serializeYamlValue(v, indent + 2)}`;
      }
      return `${pad}${safeKey}: ${serializeYamlValue(v, indent + 2)}`;
    })
    .join('\n');
}

/**
 * Formats an OpenAPI 3.1 document into clean, readable YAML.
 */
export function formatOpenApiAsYaml(doc: OpenApiDocument): string {
  return serializeYamlValue(doc, 0);
}

// --- Graph API / GraphQL Federated Schema & Live Executor ---

export const GRAPH_API_OPERATIONS: GraphOperationSpec[] = [
  {
    id: 'gq-mesh-cluster',
    name: 'meshCluster',
    kind: 'query',
    projectId: 'aether-core',
    returnType: 'MeshCluster!',
    summary: 'Inspect consistent hash ring weights and regional edge zone health',
    description:
      'Federates Aether Core control-plane routing tables with live Nexus Gateway PoP latency telemetry in a single round-trip.',
    args: [
      { name: 'clusterId', type: 'ID!', required: true, description: 'Cluster identifier (e.g. prod-eu-01).' },
      { name: 'includeDraining', type: 'Boolean', required: false, description: 'Include draining zones in ring output.' },
    ],
    sampleQuery: `query GetMeshCluster($clusterId: ID!, $includeDraining: Boolean = true) {
  meshCluster(clusterId: $clusterId, includeDraining: $includeDraining) {
    id
    revision
    policy
    failoverBudgetRatio
    zones {
      zone
      weight
      p99Ms
      state
    }
  }
}`,
    sampleVariables: JSON.stringify({ clusterId: 'prod-eu-01', includeDraining: true }, null, 2),
  },
  {
    id: 'gq-ringbuffer-metrics',
    name: 'ringBufferMetrics',
    kind: 'query',
    projectId: 'helios-runtime',
    returnType: 'RingBufferShard!',
    summary: 'Read zero-copy Helios RingBuffer occupancy and WAL commit LSN',
    description:
      'Queries worker shard watermark metrics exposed by helios_runtime::admin over the federated Graph API gateway.',
    args: [
      { name: 'shard', type: 'Int!', required: true, description: 'Zero-based worker shard index.' },
    ],
    sampleQuery: `query InspectRingBuffer($shard: Int!) {
  ringBufferMetrics(shard: $shard) {
    shard
    capacity
    occupancy
    simdBatchEnabled
    walCommitLsn
    status
  }
}`,
    sampleVariables: JSON.stringify({ shard: 0 }, null, 2),
  },
  {
    id: 'gq-telemetry-summary',
    name: 'telemetrySummary',
    kind: 'query',
    projectId: 'pypulse-sdk',
    returnType: 'TelemetryWindow!',
    summary: 'Fetch aggregated PyPulse HDR latency quantiles by service',
    description:
      'Returns p50, p95, and p99 latency histograms ingested from PyPulse SDK v3.2 clients over the selected window.',
    args: [
      { name: 'service', type: 'String!', required: true, description: 'Instrumented service name.' },
      { name: 'windowMs', type: 'Int', required: false, description: 'Aggregation window in milliseconds.' },
    ],
    sampleQuery: `query GetTelemetrySummary($service: String!, $windowMs: Int = 250) {
  telemetrySummary(service: $service, windowMs: $windowMs) {
    service
    windowMs
    sampleCount
    quantiles {
      p50Ms
      p95Ms
      p99Ms
    }
    backpressureDrops
  }
}`,
    sampleVariables: JSON.stringify({ service: 'checkout-edge', windowMs: 250 }, null, 2),
  },
  {
    id: 'gq-trigger-rollback',
    name: 'triggerRollback',
    kind: 'mutation',
    projectId: 'aether-core',
    returnType: 'RollbackPayload!',
    summary: 'Atomically swap active deployment artifact to a previous healthy release',
    description:
      'Executes a zero-downtime symlink swap across documentation and routing bundles with full audit trail capture.',
    args: [
      { name: 'input', type: 'RollbackInput!', required: true, description: 'Target project, release ID, and audit reason.' },
    ],
    sampleQuery: `mutation TriggerDeploymentRollback($input: RollbackInput!) {
  triggerRollback(input: $input) {
    rolledBack
    projectId
    activeReleaseId
    activeVersion
    swapDurationMs
  }
}`,
    sampleVariables: JSON.stringify(
      {
        input: {
          projectId: 'aether-core',
          targetReleaseId: 'dep-901',
          reason: 'Canary cross-ref gate failure',
        },
      },
      null,
      2
    ),
  },
  {
    id: 'gq-zone-failover-stream',
    name: 'zoneFailoverEvents',
    kind: 'subscription',
    projectId: 'nexus-gateway',
    returnType: 'FailoverEvent!',
    summary: 'Stream real-time EWMA weight attenuation and canary drain events',
    description:
      'Pushes signed route epoch transitions whenever a regional PoP approaches its configured failover error budget.',
    args: [
      { name: 'clusterId', type: 'ID!', required: true, description: 'Cluster to observe.' },
    ],
    sampleQuery: `subscription WatchZoneFailover($clusterId: ID!) {
  zoneFailoverEvents(clusterId: $clusterId) {
    eventId
    clusterId
    affectedZone
    previousWeight
    nextWeight
    reason
    emittedAt
  }
}`,
    sampleVariables: JSON.stringify({ clusterId: 'prod-eu-01' }, null, 2),
  },
];

export const GRAPH_API_TYPES: GraphTypeSpec[] = [
  {
    name: 'MeshCluster',
    kind: 'OBJECT',
    projectId: 'aether-core',
    description: 'Signed consistent hash ring state published by Aether Core control plane.',
    fields: [
      { name: 'id', type: 'ID!', description: 'Unique cluster identifier.' },
      { name: 'revision', type: 'Int!', description: 'Monotonic routing epoch revision.' },
      { name: 'policy', type: 'String!', description: 'Active load balancing algorithm.' },
      { name: 'failoverBudgetRatio', type: 'Float!', description: 'Max error ratio tolerated before draining.' },
      { name: 'zones', type: '[EdgeZone!]!', description: 'Weighted regional availability zones.' },
    ],
  },
  {
    name: 'EdgeZone',
    kind: 'OBJECT',
    projectId: 'nexus-gateway',
    description: 'Regional edge PoP health and EWMA traffic weight allocation.',
    fields: [
      { name: 'zone', type: 'String!', description: 'Cloud availability zone identifier.' },
      { name: 'weight', type: 'Float!', description: 'Normalized dispatch weight (0.0 to 1.0).' },
      { name: 'p99Ms', type: 'Float!', description: 'Decaying 99th percentile latency in ms.' },
      { name: 'state', type: 'ZoneState!', description: 'Current lifecycle state of the edge zone.' },
    ],
  },
  {
    name: 'ZoneState',
    kind: 'ENUM',
    projectId: 'nexus-gateway',
    description: 'Lifecycle state of an edge availability zone.',
    enumValues: [
      { name: 'HEALTHY', description: 'Accepting full weighted traffic within latency budget.' },
      { name: 'DRAINING', description: 'Completing in-flight HTTP/2 streams without new assignments.' },
      { name: 'ISOLATED', description: 'Removed from consistent hash ring after exceeding error budget.' },
    ],
  },
  {
    name: 'RingBufferShard',
    kind: 'OBJECT',
    projectId: 'helios-runtime',
    description: 'Lock-free 64-byte cache-aligned SPSC/MPSC queue telemetry for a worker shard.',
    fields: [
      { name: 'shard', type: 'Int!', description: 'Worker thread shard index.' },
      { name: 'capacity', type: 'Int!', description: 'Total ring slots allocated.' },
      { name: 'occupancy', type: 'Int!', description: 'Currently occupied frames awaiting flush.' },
      { name: 'simdBatchEnabled', type: 'Boolean!', description: 'Whether AVX2/NEON batching is active.' },
      { name: 'walCommitLsn', type: 'Int!', description: 'Latest durable io_uring WAL log sequence number.' },
      { name: 'status', type: 'String!', description: 'Nominal or backpressure watermark status.' },
    ],
  },
  {
    name: 'TelemetryWindow',
    kind: 'OBJECT',
    projectId: 'pypulse-sdk',
    description: 'Aggregated HDR latency histogram summary for a service window.',
    fields: [
      { name: 'service', type: 'String!', description: 'Service identifier.' },
      { name: 'windowMs', type: 'Int!', description: 'Histogram window duration in ms.' },
      { name: 'sampleCount', type: 'Int!', description: 'Total ingested observations.' },
      { name: 'quantiles', type: 'LatencyQuantiles!', description: 'Computed latency percentile breakdown.' },
      { name: 'backpressureDrops', type: 'Int!', description: 'Frames dropped under bounded queue overflow.' },
    ],
  },
  {
    name: 'LatencyQuantiles',
    kind: 'OBJECT',
    projectId: 'pypulse-sdk',
    description: 'Percentile latency summary in milliseconds.',
    fields: [
      { name: 'p50Ms', type: 'Float!', description: 'Median latency.' },
      { name: 'p95Ms', type: 'Float!', description: '95th percentile latency.' },
      { name: 'p99Ms', type: 'Float!', description: '99th percentile tail latency.' },
    ],
  },
  {
    name: 'RollbackInput',
    kind: 'INPUT_OBJECT',
    projectId: 'aether-core',
    description: 'Parameters required to trigger an atomic release rollback.',
    fields: [
      { name: 'projectId', type: 'ID!', description: 'Repository slug to roll back.' },
      { name: 'targetReleaseId', type: 'ID!', description: 'Healthy deployment artifact ID.' },
      { name: 'reason', type: 'String!', description: 'Audit log justification.' },
    ],
  },
  {
    name: 'RollbackPayload',
    kind: 'OBJECT',
    projectId: 'aether-core',
    description: 'Confirmation payload emitted after symlink swap completion.',
    fields: [
      { name: 'rolledBack', type: 'Boolean!', description: 'True when atomic swap succeeded.' },
      { name: 'projectId', type: 'ID!', description: 'Updated repository identifier.' },
      { name: 'activeReleaseId', type: 'ID!', description: 'Newly active release artifact ID.' },
      { name: 'activeVersion', type: 'String!', description: 'Semantic version now serving traffic.' },
      { name: 'swapDurationMs', type: 'Int!', description: 'End-to-end symlink switch latency in ms.' },
    ],
  },
  {
    name: 'FailoverEvent',
    kind: 'OBJECT',
    projectId: 'nexus-gateway',
    description: 'Real-time routing weight transition event emitted over GraphQL subscriptions.',
    fields: [
      { name: 'eventId', type: 'ID!', description: 'Unique event identifier.' },
      { name: 'clusterId', type: 'ID!', description: 'Cluster experiencing weight attenuation.' },
      { name: 'affectedZone', type: 'String!', description: 'Zone whose weight changed.' },
      { name: 'previousWeight', type: 'Float!', description: 'Weight prior to transition.' },
      { name: 'nextWeight', type: 'Float!', description: 'Updated weight after EWMA evaluation.' },
      { name: 'reason', type: 'String!', description: 'Triggering latency or error-budget rule.' },
      { name: 'emittedAt', type: 'String!', description: 'ISO-8601 emission timestamp.' },
    ],
  },
];

export function buildGraphApiSdl(): string {
  const lines: string[] = [
    '# DocAtlas Federated Graph API Schema (GraphQL SDL)',
    'schema {',
    '  query: Query',
    '  mutation: Mutation',
    '  subscription: Subscription',
    '}',
    '',
  ];

  const renderRoot = (title: string, kind: GraphOperationSpec['kind']) => {
    lines.push(`type ${title} {`);
    for (const op of GRAPH_API_OPERATIONS.filter((o) => o.kind === kind)) {
      const argStr = op.args.map((a) => `${a.name}: ${a.type}`).join(', ');
      lines.push(`  "${op.summary}"`);
      lines.push(`  ${op.name}(${argStr}): ${op.returnType}`);
    }
    lines.push('}', '');
  };

  renderRoot('Query', 'query');
  renderRoot('Mutation', 'mutation');
  renderRoot('Subscription', 'subscription');

  for (const t of GRAPH_API_TYPES) {
    lines.push(`"${t.description}"`);
    if (t.kind === 'ENUM') {
      lines.push(`enum ${t.name} {`);
      for (const v of t.enumValues ?? []) {
        lines.push(`  ${v.name}`);
      }
      lines.push('}', '');
    } else {
      const keyword = t.kind === 'INPUT_OBJECT' ? 'input' : 'type';
      lines.push(`${keyword} ${t.name} {`);
      for (const f of t.fields ?? []) {
        lines.push(`  ${f.name}: ${f.type}`);
      }
      lines.push('}', '');
    }
  }

  return lines.join('\n');
}

/**
 * Executes a GraphQL query/mutation/subscription document with JSON variables
 * against the DocAtlas federated Graph API sandbox.
 */
export function executeGraphApiQuery(
  queryText: string,
  variablesText: string
): GraphQueryExecutionResult {
  const trimmedQuery = queryText.trim();
  const executedAt = new Date().toLocaleTimeString();

  if (!trimmedQuery) {
    return {
      ok: false,
      validationError: 'GraphQL document cannot be empty.',
      operationName: 'Unknown',
      latencyMs: 0,
      complexityScore: 0,
      executedAt,
      response: {
        errors: [{ message: 'Empty GraphQL operation document.' }],
        extensions: { tracingVersion: '1.0', durationMs: 0, federatedServices: [] },
      },
      rawJson: '',
    };
  }

  if (!/\b(query|mutation|subscription)\b|\{/.test(trimmedQuery)) {
    return {
      ok: false,
      validationError: 'Invalid GraphQL syntax: expected a query, mutation, subscription, or selection set `{ ... }`.',
      operationName: 'InvalidSyntax',
      latencyMs: 0,
      complexityScore: 0,
      executedAt,
      response: {
        errors: [{ message: 'GraphQL syntax error: missing operation selection set.' }],
        extensions: { tracingVersion: '1.0', durationMs: 0, federatedServices: [] },
      },
      rawJson: '',
    };
  }

  let variables: Record<string, unknown> = {};
  if (variablesText.trim().length > 0) {
    try {
      const parsed = JSON.parse(variablesText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Variables must be a JSON object.');
      }
      variables = parsed as Record<string, unknown>;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON variables.';
      return {
        ok: false,
        validationError: `Invalid Variables JSON: ${msg}`,
        operationName: 'VariablesError',
        latencyMs: 0,
        complexityScore: 0,
        executedAt,
        response: {
          errors: [{ message: `Variables JSON error: ${msg}` }],
          extensions: { tracingVersion: '1.0', durationMs: 0, federatedServices: [] },
        },
        rawJson: '',
      };
    }
  }

  const opNameMatch = trimmedQuery.match(/\b(?:query|mutation|subscription)\s+([A-Za-z_][A-Za-z0-9_]*)/);
  const operationName = opNameMatch?.[1] ?? 'AnonymousOperation';
  const fieldLines = trimmedQuery.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length;
  const complexityScore = Math.max(4, Math.min(48, fieldLines * 2));

  let data: Record<string, unknown>;
  let federatedServices: string[];
  let latencyMs = 14 + (trimmedQuery.length % 18);

  if (trimmedQuery.includes('ringBufferMetrics')) {
    const shard = typeof variables.shard === 'number' ? variables.shard : 0;
    federatedServices = ['helios-runtime'];
    data = {
      ringBufferMetrics: {
        shard,
        capacity: 65536,
        occupancy: 1284 + shard * 73,
        simdBatchEnabled: true,
        walCommitLsn: 9948120 + shard * 128,
        status: shard > 12 ? 'ELEVATED_WATERMARK' : 'NOMINAL',
      },
    };
  } else if (trimmedQuery.includes('telemetrySummary')) {
    const service = typeof variables.service === 'string' ? variables.service : 'checkout-edge';
    const windowMs = typeof variables.windowMs === 'number' ? variables.windowMs : 250;
    federatedServices = ['pypulse-sdk', 'nexus-gateway'];
    data = {
      telemetrySummary: {
        service,
        windowMs,
        sampleCount: 412,
        quantiles: {
          p50Ms: 3.1,
          p95Ms: 8.4,
          p99Ms: 11.4,
        },
        backpressureDrops: 0,
      },
    };
  } else if (trimmedQuery.includes('triggerRollback')) {
    const inputObj =
      variables.input && typeof variables.input === 'object'
        ? (variables.input as Record<string, unknown>)
        : {};
    const projectId = typeof inputObj.projectId === 'string' ? inputObj.projectId : 'aether-core';
    const targetReleaseId =
      typeof inputObj.targetReleaseId === 'string' ? inputObj.targetReleaseId : 'dep-901';
    federatedServices = ['aether-core', 'nexus-gateway'];
    latencyMs = 42;
    data = {
      triggerRollback: {
        rolledBack: true,
        projectId,
        activeReleaseId: targetReleaseId,
        activeVersion: 'v1.2.0',
        swapDurationMs: 142,
      },
    };
  } else if (trimmedQuery.includes('zoneFailoverEvents')) {
    const clusterId = typeof variables.clusterId === 'string' ? variables.clusterId : 'prod-eu-01';
    federatedServices = ['nexus-gateway', 'aether-core'];
    data = {
      zoneFailoverEvents: {
        eventId: 'evt_ewma_8821c',
        clusterId,
        affectedZone: 'us-east-1',
        previousWeight: 0.38,
        nextWeight: 0.14,
        reason: 'p99 latency crossed 12.0ms EWMA knee threshold',
        emittedAt: '2026-12-11T11:28:04Z',
      },
    };
  } else {
    const clusterId = typeof variables.clusterId === 'string' ? variables.clusterId : 'prod-eu-01';
    const includeDraining = variables.includeDraining !== false;
    federatedServices = ['aether-core', 'nexus-gateway'];
    const zones = [
      { zone: 'eu-west-2', weight: 0.62, p99Ms: 4.8, state: 'HEALTHY' },
      { zone: 'us-east-1', weight: 0.38, p99Ms: 8.2, state: 'HEALTHY' },
      ...(includeDraining
        ? [{ zone: 'ap-southeast-1', weight: 0.0, p99Ms: 18.7, state: 'DRAINING' }]
        : []),
    ];
    data = {
      meshCluster: {
        id: clusterId,
        revision: 42,
        policy: 'ewma-consistent-hash',
        failoverBudgetRatio: 0.015,
        zones,
      },
    };
  }

  const response = {
    data,
    extensions: {
      tracingVersion: '1.0',
      durationMs: latencyMs,
      federatedServices,
    },
  };

  return {
    ok: true,
    operationName,
    latencyMs,
    complexityScore,
    executedAt,
    response,
    rawJson: JSON.stringify(response, null, 2),
  };
}
