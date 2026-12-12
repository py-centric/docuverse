import type { NextFunction, Request, Response } from 'express';

const counters = {
  requests: 0,
  errors: 0,
  authFailures: 0,
};

export function observe(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();
  res.on('finish', () => {
    counters.requests += 1;
    if (res.statusCode >= 500) counters.errors += 1;
    if (res.statusCode === 401 || res.statusCode === 403) counters.authFailures += 1;
    process.stdout.write(
      `${JSON.stringify({
        ts: new Date().toISOString(),
        level: res.statusCode >= 500 ? 'error' : 'info',
        event: 'http_request',
        method: req.method,
        path: req.path,
        status: res.statusCode,
        duration_ms: Date.now() - startedAt,
      })}\n`
    );
  });
  next();
}

export function metricsText(): string {
  return [
    '# HELP pc_http_requests_total Total HTTP requests',
    '# TYPE pc_http_requests_total counter',
    `pc_http_requests_total ${counters.requests}`,
    '# HELP pc_http_errors_total Total 5xx responses',
    '# TYPE pc_http_errors_total counter',
    `pc_http_errors_total ${counters.errors}`,
    '# HELP pc_auth_failures_total Total 401 and 403 responses',
    '# TYPE pc_auth_failures_total counter',
    `pc_auth_failures_total ${counters.authFailures}`,
    '',
  ].join('\n');
}