import type { NextFunction, Request, Response } from 'express';

type Labels = Record<string, string>;

function labelKey(labels: Labels): string {
  return Object.keys(labels)
    .sort()
    .map((key) => `${key}="${labels[key]}"`)
    .join(',');
}

function counterLine(
  name: string,
  help: string,
  value: number,
  labels?: Labels,
): string {
  const labelText = labels ? `{${labelKey(labels)}}` : '';
  return [
    `# HELP ${name} ${help}`,
    `# TYPE ${name} counter`,
    `${name}${labelText} ${value}`,
  ].join('\n');
}

const httpRequests = new Map<string, number>();
const registrySources = new Map<string, number>();
const documents = new Map<string, number>();
const architectureNodes = new Map<string, number>();
const apiOperations = new Map<string, number>();
const adrRecords = new Map<string, number>();
const clones = new Map<string, number>();

let registryProjects = 0;
let docsRenders = 0;
let searches = 0;

// Scan duration histogram (seconds). Buckets match typical sub-second to
// multi-second workspace scans.
const scanBuckets: number[] = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10,
];
const scanBucketCounts = new Map<string, number>();
let scanSum = 0;
let scanCount = 0;

export function recordHttpRequest(route: string, status: number): void {
  const key = `${route}|${status}`;
  httpRequests.set(key, (httpRequests.get(key) ?? 0) + 1);
}

export function setRegistryProjects(value: number): void {
  registryProjects = value;
}

export function recordRegistrySource(status: string): void {
  const key = status;
  registrySources.set(key, (registrySources.get(key) ?? 0) + 1);
}

export function recordDocument(project: string, count: number): void {
  documents.set(project, count);
}

export function recordArchitectureNodes(project: string, count: number): void {
  architectureNodes.set(project, count);
}

export function recordApiOperations(project: string, count: number): void {
  apiOperations.set(project, count);
}

export function recordAdrRecords(project: string, count: number): void {
  adrRecords.set(project, count);
}

export function recordClone(status: string): void {
  const key = status;
  clones.set(key, (clones.get(key) ?? 0) + 1);
}

export function observeScanDuration(seconds: number): void {
  scanCount += 1;
  scanSum += seconds;
  for (const bound of scanBuckets) {
    const le = String(bound);
    if (seconds <= bound) {
      scanBucketCounts.set(le, (scanBucketCounts.get(le) ?? 0) + 1);
    }
  }
}

export function recordDocsRender(): void {
  docsRenders += 1;
}

export function recordSearch(): void {
  searches += 1;
}

export function observe(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();
  const route = req.route?.path ?? req.path;
  res.on('finish', () => {
    recordHttpRequest(route, res.statusCode);
    if (res.statusCode >= 500) {
      // errors tracked via http status 5xx label; no separate counter needed.
    }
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
  const lines: string[] = [];

  lines.push(counterLine('docuverse_http_requests_total', 'Total HTTP requests', 0));
  for (const [key, value] of httpRequests) {
    const [route, status] = key.split('|');
    lines.push(
      counterLine(
        'docuverse_http_requests_total',
        'Total HTTP requests',
        value,
        { route, status },
      ),
    );
  }

  lines.push(
    counterLine(
      'docuverse_registry_projects_total',
      'Registered projects in the Docuverse registry',
      registryProjects,
    ),
  );

  for (const [status, value] of registrySources) {
    lines.push(
      counterLine(
        'docuverse_registry_sources_total',
        'Registry source summaries by status',
        value,
        { status },
      ),
    );
  }

  for (const [project, value] of documents) {
    lines.push(
      counterLine(
        'docuverse_documents_total',
        'Ingested documents by project',
        value,
        { project },
      ),
    );
  }

  for (const [project, value] of architectureNodes) {
    lines.push(
      counterLine(
        'docuverse_architecture_nodes_total',
        'Architecture IR nodes by project',
        value,
        { project },
      ),
    );
  }

  for (const [project, value] of apiOperations) {
    lines.push(
      counterLine(
        'docuverse_api_operations_total',
        'OpenAPI operations by project',
        value,
        { project },
      ),
    );
  }

  for (const [project, value] of adrRecords) {
    lines.push(
      counterLine(
        'docuverse_adr_records_total',
        'ADR records by project',
        value,
        { project },
      ),
    );
  }

  for (const [status, value] of clones) {
    lines.push(
      counterLine(
        'docuverse_clone_total',
        'Native git clone outcomes by status',
        value,
        { status },
      ),
    );
  }

  // Scan duration histogram.
  lines.push('# HELP docuverse_scan_duration_seconds Scan duration in seconds');
  lines.push('# TYPE docuverse_scan_duration_seconds histogram');
  for (const bound of scanBuckets) {
    const le = String(bound);
    lines.push(
      `docuverse_scan_duration_seconds_bucket{le="${le}"} ${scanBucketCounts.get(le) ?? 0}`,
    );
  }
  lines.push(
    `docuverse_scan_duration_seconds_bucket{le="+Inf"} ${scanCount}`,
  );
  lines.push(`docuverse_scan_duration_seconds_sum ${scanSum}`);
  lines.push(`docuverse_scan_duration_seconds_count ${scanCount}`);

  lines.push(
    counterLine(
      'docuverse_docs_render_total',
      'Markdown docs rendered by the client',
      docsRenders,
    ),
  );
  lines.push(
    counterLine(
      'docuverse_search_total',
      'Search queries executed',
      searches,
    ),
  );

  lines.push('');
  return lines.join('\n');
}
