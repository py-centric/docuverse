import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RATE_LIMIT_HEADERS,
  RATE_LIMIT_TIERS,
  evaluateRateLimitSimulation,
  generateRateLimitRetrySnippet,
} from './apiRateLimits';

test('RATE_LIMIT_TIERS and RATE_LIMIT_HEADERS expose full tier specs and X-RateLimit-Remaining', () => {
  assert.equal(RATE_LIMIT_TIERS.length, 4);
  const rpmList = RATE_LIMIT_TIERS.map((t) => t.requestsPerMinute);
  assert.deepEqual(rpmList, [60, 600, 3000, 15000]);

  const headerNames = RATE_LIMIT_HEADERS.map((h) => h.name);
  assert.ok(headerNames.includes('X-RateLimit-Limit'));
  assert.ok(headerNames.includes('X-RateLimit-Remaining'));
  assert.ok(headerNames.includes('X-RateLimit-Reset'));
  assert.ok(headerNames.includes('Retry-After'));
});

test('evaluateRateLimitSimulation returns 200 OK with positive X-RateLimit-Remaining under quota', () => {
  const result = evaluateRateLimitSimulation({
    tierId: 'pro',
    requestsSentInWindow: 120,
    endpointWeight: 2,
    windowElapsedSeconds: 20,
    endpointPath: '/v1/telemetry/ingest',
  });

  assert.equal(result.status, 200);
  assert.equal(result.statusText, 'OK');
  assert.equal(result.limit, 600);
  assert.equal(result.effectiveCost, 240);
  assert.equal(result.remaining, 360);
  assert.equal(result.utilizationPercent, 40);
  assert.equal(result.retryAfterSeconds, null);
  assert.equal(result.headers['X-RateLimit-Remaining'], '360');
  assert.equal(result.headers['Retry-After'], undefined);
  assert.match(result.rawHttpResponse, /^HTTP\/2 200 OK/);
});

test('evaluateRateLimitSimulation transitions to 429 Too Many Requests when weighted usage meets or exceeds limit', () => {
  const result = evaluateRateLimitSimulation({
    tierId: 'free',
    requestsSentInWindow: 35,
    endpointWeight: 2,
    windowElapsedSeconds: 42,
    endpointPath: '/v1/telemetry/ingest',
  });

  assert.equal(result.status, 429);
  assert.equal(result.statusText, 'Too Many Requests');
  assert.equal(result.remaining, 0);
  assert.equal(result.utilizationPercent, 100);
  assert.equal(result.retryAfterSeconds, 18);
  assert.equal(result.headers['X-RateLimit-Remaining'], '0');
  assert.equal(result.headers['Retry-After'], '18');
  assert.equal(result.headers['Content-Type'], 'application/problem+json; charset=utf-8');
  assert.equal(result.jsonBody.status, 429);
  assert.equal(result.jsonBody.code, 'RATE_LIMIT_EXCEEDED');
  assert.match(result.rawHttpResponse, /^HTTP\/2 429 Too Many Requests/);
  assert.match(result.rawHttpResponse, /X-RateLimit-Remaining: 0/);
  assert.match(result.rawHttpResponse, /Retry-After: 18/);
});

test('generateRateLimitRetrySnippet produces language-specific backoff handlers referencing X-RateLimit-Remaining and Retry-After', () => {
  const ts = generateRateLimitRetrySnippet('typescript', 'pro', '/v1/telemetry/ingest');
  const py = generateRateLimitRetrySnippet('python', 'free', '/v1/routes/active');
  const go = generateRateLimitRetrySnippet('go', 'scale', '/v1/deployments/rollback');
  const curl = generateRateLimitRetrySnippet('curl', 'enterprise', '/v1/telemetry/ingest');

  assert.ok(ts.includes('X-RateLimit-Remaining'));
  assert.ok(ts.includes('Retry-After'));
  assert.ok(py.includes('X-RateLimit-Remaining'));
  assert.ok(py.includes('Retry-After'));
  assert.ok(go.includes('StatusTooManyRequests'));
  assert.ok(go.includes('Retry-After'));
  assert.ok(curl.includes('15000 req/min'));
});
