export type RateLimitTierId = 'free' | 'pro' | 'scale' | 'enterprise';

export type RateLimitRetryLanguage = 'curl' | 'typescript' | 'python' | 'go';

export interface RateLimitTierSpec {
  id: RateLimitTierId;
  name: string;
  audience: string;
  requestsPerMinute: number;
  burstCapacity: number;
  dailyQuota: number;
  concurrentStreams: number;
  algorithm: string;
  windowSeconds: number;
  retryGuidance: string;
}

export interface RateLimitHeaderSpec {
  name: string;
  type: string;
  example: string;
  throttledExample: string;
  description: string;
}

export interface RateLimitSimulationInput {
  tierId: RateLimitTierId;
  requestsSentInWindow: number;
  endpointWeight?: number;
  windowElapsedSeconds?: number;
  endpointPath?: string;
}

export interface RateLimitSimulationResult {
  tier: RateLimitTierSpec;
  status: 200 | 429;
  statusText: 'OK' | 'Too Many Requests';
  limit: number;
  effectiveCost: number;
  remaining: number;
  utilizationPercent: number;
  resetEpochSeconds: number;
  retryAfterSeconds: number | null;
  headers: Record<string, string>;
  rawHttpResponse: string;
  jsonBody: Record<string, unknown>;
  jsonBodyPretty: string;
}

export const RATE_LIMIT_TIERS: RateLimitTierSpec[] = [
  {
    id: 'free',
    name: 'Developer (Free)',
    audience: 'Local prototyping & personal integrations',
    requestsPerMinute: 60,
    burstCapacity: 20,
    dailyQuota: 10000,
    concurrentStreams: 4,
    algorithm: 'Token Bucket + Sliding Window',
    windowSeconds: 60,
    retryGuidance: 'Honor Retry-After and cap client concurrency at 2 workers.',
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'Production apps & regional ingestion pipelines',
    requestsPerMinute: 600,
    burstCapacity: 150,
    dailyQuota: 250000,
    concurrentStreams: 24,
    algorithm: 'Token Bucket + Sliding Window',
    windowSeconds: 60,
    retryGuidance: 'Use decorrelated exponential jitter when X-RateLimit-Remaining < 10%.',
  },
  {
    id: 'scale',
    name: 'Scale',
    audience: 'Multi-region fleets & high-frequency telemetry',
    requestsPerMinute: 3000,
    burstCapacity: 750,
    dailyQuota: 2500000,
    concurrentStreams: 100,
    algorithm: 'Distributed GCRA (Global Edge Sync)',
    windowSeconds: 60,
    retryGuidance: 'Batch HDR payloads via /v1/telemetry/ingest to reduce per-request weight.',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'Dedicated edge partitions & custom SLAs',
    requestsPerMinute: 15000,
    burstCapacity: 3500,
    dailyQuota: 25000000,
    concurrentStreams: 500,
    algorithm: 'Dedicated Edge Partition GCRA',
    windowSeconds: 60,
    retryGuidance: 'Dedicated quota pools per tenant key with zero noisy-neighbor contention.',
  },
];

export const RATE_LIMIT_HEADERS: RateLimitHeaderSpec[] = [
  {
    name: 'X-RateLimit-Limit',
    type: 'integer',
    example: '600',
    throttledExample: '600',
    description:
      'Maximum weighted request units permitted within the active 60-second sliding window for the authenticated API key tier.',
  },
  {
    name: 'X-RateLimit-Remaining',
    type: 'integer',
    example: '418',
    throttledExample: '0',
    description:
      'Number of request units still available before throttling engages. When this reaches 0, subsequent calls fail with HTTP 429 until tokens replenish.',
  },
  {
    name: 'X-RateLimit-Reset',
    type: 'unix-epoch (s)',
    example: '1797024060',
    throttledExample: '1797024060',
    description:
      'UTC Unix timestamp (in seconds) when the current rate limit window resets to full capacity.',
  },
  {
    name: 'X-RateLimit-Policy',
    type: 'string',
    example: '600;w=60;burst=150;tier="pro"',
    throttledExample: '600;w=60;burst=150;tier="pro"',
    description:
      'Structured policy descriptor advertising the quota limit, window length in seconds, burst capacity, and active tier.',
  },
  {
    name: 'Retry-After',
    type: 'integer (seconds)',
    example: '(omitted on 2xx)',
    throttledExample: '24',
    description:
      'Included exclusively on HTTP 429 responses. Minimum number of seconds the client must wait before sending the next request.',
  },
  {
    name: 'X-RateLimit-Scope',
    type: 'enum',
    example: 'token:org_nexus_prod',
    throttledExample: 'token:org_nexus_prod',
    description:
      'Identifies the enforcement bucket that evaluated the request (API token, workspace tenant, or edge IP fallback).',
  },
];

export const ENDPOINT_COST_WEIGHTS: {
  path: string;
  method: 'GET' | 'POST';
  weight: number;
  note: string;
}[] = [
  {
    path: '/v1/routes/active',
    method: 'GET',
    weight: 1,
    note: 'Cached edge read -- standard 1 unit per call.',
  },
  {
    path: '/v1/telemetry/ingest',
    method: 'POST',
    weight: 2,
    note: 'Batched histogram write -- 2 units per payload (up to 500 samples).',
  },
  {
    path: '/v1/deployments/rollback',
    method: 'POST',
    weight: 5,
    note: 'Control-plane mutation -- 5 units with strict burst guard.',
  },
];

export const RETRY_SNIPPET_LANGUAGES: { id: RateLimitRetryLanguage; label: string }[] = [
  { id: 'curl', label: 'cURL' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
];

// Deterministic reference epoch so docs and unit tests stay reproducible across environments
const REFERENCE_WINDOW_BASE_EPOCH = 1797024000;

export function getRateLimitTier(tierId: RateLimitTierId): RateLimitTierSpec {
  return RATE_LIMIT_TIERS.find((t) => t.id === tierId) ?? RATE_LIMIT_TIERS[1];
}

/**
 * Evaluates a live token-bucket/window rate-limit check and constructs realistic
 * response headers (`X-RateLimit-Remaining`, `Retry-After`, etc.) plus full HTTP 429 payloads.
 */
export function evaluateRateLimitSimulation(
  input: RateLimitSimulationInput
): RateLimitSimulationResult {
  const tier = getRateLimitTier(input.tierId);
  const weight = Math.max(1, Math.round(input.endpointWeight ?? 1));
  const sent = Math.max(0, Math.round(input.requestsSentInWindow));
  const elapsed = Math.min(tier.windowSeconds - 1, Math.max(1, Math.round(input.windowElapsedSeconds ?? 36)));
  const secondsUntilReset = Math.max(1, tier.windowSeconds - elapsed);
  const resetEpochSeconds = REFERENCE_WINDOW_BASE_EPOCH + tier.windowSeconds;
  const endpointPath = input.endpointPath?.trim() || '/v1/telemetry/ingest';

  const effectiveCost = sent * weight;
  const rawRemaining = tier.requestsPerMinute - effectiveCost;
  const isThrottled = rawRemaining <= 0;
  const remaining = Math.max(0, rawRemaining);
  const utilizationPercent = Math.min(
    100,
    Math.round((effectiveCost / tier.requestsPerMinute) * 100)
  );

  const policyValue = `${tier.requestsPerMinute};w=${tier.windowSeconds};burst=${tier.burstCapacity};tier="${tier.id}"`;
  const requestId = `req_rl_${tier.id}_${String(effectiveCost).padStart(4, '0')}`;

  const headers: Record<string, string> = {
    'Content-Type': isThrottled
      ? 'application/problem+json; charset=utf-8'
      : 'application/json; charset=utf-8',
    'X-RateLimit-Limit': String(tier.requestsPerMinute),
    'X-RateLimit-Remaining': String(remaining),
    'X-RateLimit-Reset': String(resetEpochSeconds),
    'X-RateLimit-Policy': policyValue,
    'X-RateLimit-Scope': `token:org_docatlas_${tier.id}`,
    'X-Request-Id': requestId,
  };

  let retryAfterSeconds: number | null = null;
  let jsonBody: Record<string, unknown>;

  if (isThrottled) {
    retryAfterSeconds = secondsUntilReset;
    headers['Retry-After'] = String(secondsUntilReset);
    jsonBody = {
      type: 'https://docs.docatlas.dev/errors/rate-limit-exceeded',
      title: 'Too Many Requests',
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      detail: `Tier "${tier.name}" quota of ${tier.requestsPerMinute} weighted units per ${tier.windowSeconds}s window has been exhausted on ${endpointPath}. Retry after ${secondsUntilReset} seconds.`,
      instance: endpointPath,
      request_id: requestId,
      rate_limit: {
        tier: tier.id,
        limit: tier.requestsPerMinute,
        remaining: 0,
        consumed_units: effectiveCost,
        request_weight: weight,
        burst_capacity: tier.burstCapacity,
        reset_at: resetEpochSeconds,
        retry_after_seconds: secondsUntilReset,
      },
    };
  } else {
    jsonBody = {
      status: 'accepted',
      endpoint: endpointPath,
      request_id: requestId,
      rate_limit: {
        tier: tier.id,
        limit: tier.requestsPerMinute,
        remaining,
        consumed_units: effectiveCost,
        request_weight: weight,
        reset_at: resetEpochSeconds,
      },
    };
  }

  const jsonBodyPretty = JSON.stringify(jsonBody, null, 2);
  const status: 200 | 429 = isThrottled ? 429 : 200;
  const statusText: 'OK' | 'Too Many Requests' = isThrottled ? 'Too Many Requests' : 'OK';

  const headerLines = Object.entries(headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');

  const rawHttpResponse = `HTTP/2 ${status} ${statusText}\n${headerLines}\n\n${jsonBodyPretty}`;

  return {
    tier,
    status,
    statusText,
    limit: tier.requestsPerMinute,
    effectiveCost,
    remaining,
    utilizationPercent,
    resetEpochSeconds,
    retryAfterSeconds,
    headers,
    rawHttpResponse,
    jsonBody,
    jsonBodyPretty,
  };
}

/**
 * Generates copy-ready client backoff snippets that inspect `X-RateLimit-Remaining`
 * and handle `429 Too Many Requests` with `Retry-After` + jitter.
 */
export function generateRateLimitRetrySnippet(
  language: RateLimitRetryLanguage,
  tierId: RateLimitTierId,
  endpointPath = '/v1/telemetry/ingest'
): string {
  const tier = getRateLimitTier(tierId);
  const url = `https://api.nexus.internal${endpointPath}`;

  if (language === 'curl') {
    return `# Inspect live rate-limit headers (${tier.name} tier: ${tier.requestsPerMinute} req/min)
curl -i -X POST "${url}" \\
  -H "Authorization: Bearer $DOCATLAS_API_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"cluster":"us-east-1","samples":250}'

# Check X-RateLimit-Remaining and Retry-After on HTTP 429 responses`;
  }

  if (language === 'python') {
    return `import random, time, httpx

URL = "${url}"
HEADERS = {"Authorization": "Bearer YOUR_API_TOKEN"}

def send_with_backoff(payload: dict, max_retries: int = 4) -> dict:
    for attempt in range(max_retries):
        resp = httpx.post(URL, json=payload, headers=HEADERS, timeout=10.0)
        remaining = int(resp.headers.get("X-RateLimit-Remaining", "1"))

        if resp.status_code != 429:
            resp.raise_for_status()
            if remaining <= ${Math.max(1, Math.round(tier.requestsPerMinute * 0.05))}:
                time.sleep(0.25)  # Proactive pacing near ${tier.name} limit
            return resp.json()

        retry_after = float(resp.headers.get("Retry-After", 2 ** attempt))
        jitter = random.uniform(0.1, 0.45)
        time.sleep(retry_after + jitter)

    raise RuntimeError("Rate limit retries exhausted (HTTP 429)")`;
  }

  if (language === 'go') {
    return `package client

import (
	"fmt"
	"math"
	"math/rand"
	"net/http"
	"strconv"
	"time"
)

func DoWithRateLimitBackoff(httpClient *http.Client, req *http.Request) (*http.Response, error) {
	for attempt := 0; attempt < 4; attempt++ {
		resp, err := httpClient.Do(req)
		if err != nil {
			return nil, err
		}
		if resp.StatusCode != http.StatusTooManyRequests {
			return resp, nil
		}

		waitSec := math.Pow(2, float64(attempt))
		if ra := resp.Header.Get("Retry-After"); ra != "" {
			if parsed, convErr := strconv.ParseFloat(ra, 64); convErr == nil {
				waitSec = parsed
			}
		}
		resp.Body.Close()
		jitter := time.Duration(100+rand.Intn(350)) * time.Millisecond
		time.Sleep(time.Duration(waitSec*float64(time.Second)) + jitter)
	}
	return nil, fmt.Errorf("exceeded ${tier.name} rate limit (${tier.requestsPerMinute} req/min)")
}`;
  }

  return `async function callWithRateLimitBackoff(payload: Record<string, unknown>, maxRetries = 4) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const res = await fetch('${url}', {
      method: 'POST',
      headers: {
        Authorization: \`Bearer \${process.env.DOCATLAS_API_TOKEN}\`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const remaining = Number(res.headers.get('X-RateLimit-Remaining') ?? '1');
    if (res.status !== 429) {
      if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
      if (remaining === 0) {
        console.warn('Quota exhausted on ${tier.name} tier -- throttle next batch');
      }
      return res.json();
    }

    const retryAfterSec = Number(res.headers.get('Retry-After') ?? 2 ** attempt);
    const jitterMs = Math.floor(100 + Math.random() * 350);
    await new Promise((r) => setTimeout(r, retryAfterSec * 1000 + jitterMs));
  }
  throw new Error('429 Too Many Requests: retry budget exhausted');
}`;
}
