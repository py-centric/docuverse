import type { ApiEndpoint } from '../types/docs';

export type MockStatusCode = '200' | '400' | '500';

export type JsonNodeValueType =
  | 'object'
  | 'array'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null';

export interface JsonSchemaTreeNode {
  id: string;
  key: string;
  type: JsonNodeValueType;
  value?: string | number | boolean | null;
  children?: JsonSchemaTreeNode[];
  itemCount?: number;
}

export interface MockResponseVariant {
  tab: MockStatusCode;
  status: number;
  statusText: string;
  description: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
  rawJson: string;
}

export interface ConsoleHeaderEntry {
  key: string;
  value: string;
}

export interface ConsoleExecutionInput {
  endpoint: ApiEndpoint;
  paramValues: Record<string, string>;
  customHeaders: ConsoleHeaderEntry[];
  bodyText: string;
  authToken: string;
  simulateStatus: 'auto' | MockStatusCode;
}

export interface ConsoleExecutionResult {
  ok: boolean;
  validationError?: string;
  requestUrl: string;
  method: ApiEndpoint['method'];
  status: number;
  statusText: string;
  latencyMs: number;
  sizeBytes: number;
  executedAt: string;
  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;
  body: Record<string, unknown>;
  rawJson: string;
}

/**
 * Recursively parses any JSON-serializable value into a collapsible node tree
 * with deterministic path IDs and type annotations.
 */
export function buildJsonTreeFromValue(
  value: unknown,
  key = 'response',
  pathPrefix = 'root'
): JsonSchemaTreeNode {
  if (value === null || value === undefined) {
    return { id: pathPrefix, key, type: 'null', value: null };
  }
  if (Array.isArray(value)) {
    const children = value.map((item, index) =>
      buildJsonTreeFromValue(item, `[${index}]`, `${pathPrefix}[${index}]`)
    );
    return {
      id: pathPrefix,
      key,
      type: 'array',
      itemCount: children.length,
      children,
    };
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    const children = entries.map(([childKey, childVal]) =>
      buildJsonTreeFromValue(childVal, childKey, `${pathPrefix}.${childKey}`)
    );
    return {
      id: pathPrefix,
      key,
      type: 'object',
      itemCount: children.length,
      children,
    };
  }
  if (typeof value === 'string') {
    return { id: pathPrefix, key, type: 'string', value };
  }
  if (typeof value === 'number') {
    return { id: pathPrefix, key, type: 'number', value };
  }
  return { id: pathPrefix, key, type: 'boolean', value: Boolean(value) };
}

/**
 * Collects all object/array node IDs that can be expanded or collapsed.
 */
export function collectExpandableNodeIds(node: JsonSchemaTreeNode): string[] {
  const ids: string[] = [];
  if ((node.type === 'object' || node.type === 'array') && node.children && node.children.length > 0) {
    ids.push(node.id);
    for (const child of node.children) {
      ids.push(...collectExpandableNodeIds(child));
    }
  }
  return ids;
}

function safeParseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { data: parsed };
  } catch {
    return { raw };
  }
}

/**
 * Generates realistic, endpoint-aware mock responses for 200 (Success),
 * 400 (Bad Request), and 500 (Internal Server Error) status code tabs.
 */
export function buildMockResponseForStatus(
  endpoint: ApiEndpoint,
  tab: MockStatusCode
): MockResponseVariant {
  const traceSlug = endpoint.id.replace(/[^a-z0-9]/gi, '').slice(0, 10) || 'docatlas';
  const baseHeaders: Record<string, string> = {
    'content-type': 'application/json; charset=utf-8',
    'x-docatlas-version': endpoint.version,
    'x-request-id': `req_${traceSlug}_94c2`,
    'cache-control': 'no-store',
  };

  if (tab === '200') {
    const parsedSuccess = safeParseJsonObject(endpoint.responseExample);
    const enrichedSuccess: Record<string, unknown> = {
      ...parsedSuccess,
      meta: {
        endpoint: endpoint.path,
        version: endpoint.version,
        sourceEngine: endpoint.sourceEngine,
        requestId: baseHeaders['x-request-id'],
      },
    };
    const status = endpoint.responseStatus >= 200 && endpoint.responseStatus < 300
      ? endpoint.responseStatus
      : 200;
    const statusText = status === 202 ? 'Accepted' : status === 201 ? 'Created' : 'OK';
    return {
      tab: '200',
      status,
      statusText,
      description: `Successful ${endpoint.method} response payload returned by ${endpoint.projectId}.`,
      headers: {
        ...baseHeaders,
        'x-ratelimit-remaining': '498',
      },
      body: enrichedSuccess,
      rawJson: JSON.stringify(enrichedSuccess, null, 2),
    };
  }

  if (tab === '400') {
    const primaryParam = endpoint.params.find((p) => p.required) ?? endpoint.params[0];
    const invalidField = primaryParam?.name ?? 'payload';
    const expectedType = primaryParam?.type ?? 'object';
    const body: Record<string, unknown> = {
      error: {
        code: 'INVALID_REQUEST_PARAMETER',
        message: `Validation failed for ${endpoint.method} ${endpoint.path}.`,
        status: 400,
        fieldErrors: [
          {
            field: invalidField,
            location: primaryParam?.in ?? 'body',
            expectedType,
            reason: primaryParam
              ? `Parameter '${invalidField}' must be a non-empty valid ${expectedType}.`
              : 'Request body failed JSON schema validation.',
          },
        ],
      },
      request: {
        id: baseHeaders['x-request-id'],
        path: endpoint.path,
        documentation: `https://docs.docatlas.dev/${endpoint.projectId}/${endpoint.version}/errors#invalid-request`,
      },
    };
    return {
      tab: '400',
      status: 400,
      statusText: 'Bad Request',
      description: 'Client validation error when required parameters, headers, or JSON body fields fail contract checks.',
      headers: {
        ...baseHeaders,
        'x-validation-stage': 'edge-schema-gate',
      },
      body,
      rawJson: JSON.stringify(body, null, 2),
    };
  }

  const body: Record<string, unknown> = {
    error: {
      code: 'UPSTREAM_RUNTIME_FAULT',
      message: `Upstream service ${endpoint.projectId} failed to complete ${endpoint.method} ${endpoint.path} within the SLA deadline.`,
      status: 500,
      retryable: true,
      retryAfterMs: 1500,
      diagnostics: {
        traceId: `trc_${traceSlug}_500f8a`,
        service: endpoint.projectId,
        version: endpoint.version,
        faultDomain: endpoint.sourceEngine === 'cargo' ? 'ringbuffer-wal-flush' : 'control-plane-quorum',
      },
    },
    remediation: {
      hint: 'Retry with exponential backoff and preserve the original X-Idempotency-Key header.',
      statusPage: 'https://status.docatlas.dev',
    },
  };

  return {
    tab: '500',
    status: 500,
    statusText: 'Internal Server Error',
    description: 'Transient upstream fault envelope with trace diagnostics and idempotent retry guidance.',
    headers: {
      ...baseHeaders,
      'retry-after': '2',
      'x-fault-injected': 'simulated-500',
    },
    body,
    rawJson: JSON.stringify(body, null, 2),
  };
}

function getEffectiveParamValue(
  endpointId: string,
  name: string,
  fallback: string,
  paramValues: Record<string, string>
): string {
  const scoped = `${endpointId}:${name}`;
  if (scoped in paramValues) return paramValues[scoped];
  if (name in paramValues) return paramValues[name];
  return fallback;
}

/**
 * Executes an interactive live testing console request against the selected endpoint,
 * validating JSON payloads and required parameters while echoing live user values.
 */
export function executeConsoleRequest(input: ConsoleExecutionInput): ConsoleExecutionResult {
  const { endpoint, paramValues, customHeaders, bodyText, authToken, simulateStatus } = input;
  const baseUrl = 'https://api.docatlas.dev';

  let resolvedPath = endpoint.path;
  const queryEntries: Array<[string, string]> = [];
  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
  };
  const missingRequired: Array<{ name: string; location: string; type: string }> = [];

  for (const param of endpoint.params) {
    const val = getEffectiveParamValue(endpoint.id, param.name, param.example, paramValues).trim();
    if (param.required && val.length === 0) {
      missingRequired.push({ name: param.name, location: param.in, type: param.type });
    }
    if (param.in === 'path') {
      resolvedPath = resolvedPath.replace(
        new RegExp(`\\{${param.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`, 'g'),
        encodeURIComponent(val || param.example || param.name)
      );
    } else if (param.in === 'query' && val.length > 0) {
      queryEntries.push([param.name, val]);
    } else if (param.in === 'header' && val.length > 0) {
      requestHeaders[param.name] = val;
    }
  }

  if (!endpoint.auth.toLowerCase().includes('mtls') && authToken.trim()) {
    requestHeaders.Authorization = authToken.trim().startsWith('Bearer ')
      ? authToken.trim()
      : `Bearer ${authToken.trim()}`;
  }

  for (const h of customHeaders) {
    const k = h.key.trim();
    const v = h.value.trim();
    if (k && v) {
      requestHeaders[k] = v;
    }
  }

  const normalizedPath = resolvedPath.startsWith('/') ? resolvedPath : `/${resolvedPath}`;
  const qs = queryEntries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  const requestUrl = qs ? `${baseUrl}${normalizedPath}?${qs}` : `${baseUrl}${normalizedPath}`;

  // Validate JSON body for write methods when body text is provided
  let parsedRequestBody: Record<string, unknown> | null = null;
  const hasBodyInput = bodyText.trim().length > 0;
  if (hasBodyInput && ['POST', 'PUT', 'PATCH'].includes(endpoint.method)) {
    try {
      const parsed = JSON.parse(bodyText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsedRequestBody = parsed as Record<string, unknown>;
      } else {
        parsedRequestBody = { payload: parsed };
      }
      requestHeaders['Content-Type'] = 'application/json';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
      return {
        ok: false,
        validationError: `Invalid JSON request body: ${msg}`,
        requestUrl,
        method: endpoint.method,
        status: 0,
        statusText: 'Client Validation Error',
        latencyMs: 0,
        sizeBytes: 0,
        executedAt: new Date().toLocaleTimeString(),
        requestHeaders,
        responseHeaders: {},
        body: {},
        rawJson: '',
      };
    }
  }

  // Determine effective response variant
  const executedAt = new Date().toLocaleTimeString();
  const baseLatency = 19 + ((endpoint.path.length * 3 + Object.keys(requestHeaders).length * 5) % 34);

  if (simulateStatus === '400' || (simulateStatus === 'auto' && missingRequired.length > 0)) {
    const variant = buildMockResponseForStatus(endpoint, '400');
    const body: Record<string, unknown> =
      missingRequired.length > 0
        ? {
            ...variant.body,
            error: {
              ...(variant.body.error as Record<string, unknown>),
              fieldErrors: missingRequired.map((m) => ({
                field: m.name,
                location: m.location,
                expectedType: m.type,
                reason: `Required ${m.location} parameter '${m.name}' cannot be empty.`,
              })),
            },
          }
        : variant.body;
    const rawJson = JSON.stringify(body, null, 2);
    return {
      ok: true,
      requestUrl,
      method: endpoint.method,
      status: 400,
      statusText: 'Bad Request',
      latencyMs: Math.max(8, baseLatency - 7),
      sizeBytes: new TextEncoder().encode(rawJson).length,
      executedAt,
      requestHeaders,
      responseHeaders: variant.headers,
      body,
      rawJson,
    };
  }

  if (simulateStatus === '500') {
    const variant = buildMockResponseForStatus(endpoint, '500');
    return {
      ok: true,
      requestUrl,
      method: endpoint.method,
      status: 500,
      statusText: 'Internal Server Error',
      latencyMs: baseLatency + 145,
      sizeBytes: new TextEncoder().encode(variant.rawJson).length,
      executedAt,
      requestHeaders,
      responseHeaders: variant.headers,
      body: variant.body,
      rawJson: variant.rawJson,
    };
  }

  // Success execution -- merge live user test parameters & request body into echoed metadata
  const variant = buildMockResponseForStatus(endpoint, '200');
  const liveBody: Record<string, unknown> = {
    ...variant.body,
  };

  // Reflect edited query/path/body values cleanly inside live response
  for (const [qKey, qVal] of queryEntries) {
    if (qKey === 'shard' && !Number.isNaN(Number(qVal))) {
      liveBody.shard = Number(qVal);
    }
  }
  if (parsedRequestBody && typeof parsedRequestBody.targetReleaseId === 'string') {
    liveBody.activeReleaseId = parsedRequestBody.targetReleaseId;
  }

  liveBody.liveExecution = {
    resolvedUrl: requestUrl,
    receivedHeaders: Object.keys(requestHeaders).length,
    echoedQuery: Object.fromEntries(queryEntries),
    ...(parsedRequestBody ? { receivedBodyKeys: Object.keys(parsedRequestBody) } : {}),
  };

  const rawJson = JSON.stringify(liveBody, null, 2);
  return {
    ok: true,
    requestUrl,
    method: endpoint.method,
    status: variant.status,
    statusText: variant.statusText,
    latencyMs: baseLatency,
    sizeBytes: new TextEncoder().encode(rawJson).length,
    executedAt,
    requestHeaders,
    responseHeaders: {
      ...variant.headers,
      'x-docatlas-console': 'live-sandbox',
    },
    body: liveBody,
    rawJson,
  };
}
