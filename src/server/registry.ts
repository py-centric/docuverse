import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

export type SourceKind =
  | 'markdown'
  | 'pc-sitemap-arch-ir'
  | 'openapi'
  | 'adr-register'
  | 'mermaid'
  | 'radar'
  | 'releases';

export interface DocsManifestSource {
  id: string;
  kind: SourceKind;
  path: string;
  glob?: string;
  sensitivity?: 'public' | 'internal' | 'restricted';
  optional?: boolean;
}

export interface DocsManifest {
  $schema?: string;
  schemaVersion: '1.0';
  project: {
    id: string;
    name: string;
    version: string;
    layer: 'L0' | 'L1' | 'L2' | 'L3';
    engagementTier: 'internal' | 'internal-adjacent' | 'client';
    licensePosture:
      | 'osi-permissive'
      | 'osi-weak-copyleft'
      | 'osi-strong-copyleft'
      | 'proprietary-commercial'
      | 'dual-licensed';
    license?: string;
    sensitivity: 'public' | 'internal' | 'restricted';
    description?: string;
    repository?: string;
    commit?: string;
  };
  entrypoints?: Record<string, string>;
  sources: DocsManifestSource[];
  links?: {
    docuverse?: string;
    ossRadar?: string;
    pcSitemap?: string;
  };
}

export interface SourceSummary {
  id: string;
  kind: SourceKind;
  path: string;
  status: 'ok' | 'missing' | 'error';
  detail?: string;
  counts?: Record<string, number>;
}

export interface ArchitectureNodeSummary {
  id: string;
  kind: string;
  label: string;
  trustZone: string;
  evidenceCount: number;
}

export interface ArchitectureEdgeSummary {
  source: string;
  target: string;
  kind: string;
}

export interface ArchitectureSummary {
  schemaVersion: string;
  generatedAt: string | null;
  commit: string | null;
  nodeCount: number;
  edgeCount: number;
  evidenceCount: number;
  nodeKinds: Record<string, number>;
  trustZones: Record<string, number>;
  edgeKinds: Record<string, number>;
  nodes: ArchitectureNodeSummary[];
  edges: ArchitectureEdgeSummary[];
}

export interface MarkdownFileSummary {
  title: string;
  path: string;
  sizeBytes: number;
}

export interface MarkdownSummary {
  totalFiles: number;
  files: MarkdownFileSummary[];
  mermaidBlocks: number;
}

export interface OpenApiOperationSummary {
  method: string;
  path: string;
  operationId: string | null;
}

export interface OpenApiSummary {
  title: string;
  version: string;
  pathCount: number;
  operationCount: number;
  operations: OpenApiOperationSummary[];
}

export interface AdrRecordSummary {
  id: string;
  title: string;
  status: string;
  path: string;
}

export interface AdrSummary {
  total: number;
  records: AdrRecordSummary[];
}

export interface RegistryProject {
  project: DocsManifest['project'];
  root: string;
  manifestPath: string;
  generatedAt: string;
  commit: string | null;
  entrypoints: Record<string, string>;
  links: DocsManifest['links'];
  sources: SourceSummary[];
  architecture: ArchitectureSummary | null;
  markdown: MarkdownSummary | null;
  openapi: OpenApiSummary | null;
  adrs: AdrSummary | null;
}

export interface RegistryDocument {
  schemaVersion: '1.0';
  generatedAt: string;
  projects: RegistryProject[];
}

const SKIP_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'dist',
  'dist-desktop',
  'dist-server',
  'dist-afrihost',
  'coverage',
  'target',
  '.venv',
  'venv',
  '.next',
  '.aistudio',
]);

function readText(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

function extractMarkdownTitle(filePath: string, text: string): string {
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (frontmatter) {
    const title = frontmatter[1].match(/^title:\s*(.+)$/m);
    if (title) return title[1].trim().replace(/^["']|["']$/g, '');
  }
  const heading = text.match(/^#\s+(.+)$/m);
  return heading?.[1]?.trim() ?? path.basename(filePath);
}

function listMarkdownFiles(target: string): string[] {
  if (!fs.existsSync(target)) return [];
  const stat = fs.statSync(target);
  if (stat.isFile()) return target.toLowerCase().endsWith('.md') || target.toLowerCase().endsWith('.mdx') ? [target] : [];
  const files: string[] = [];
  const walk = (directory: string) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (SKIP_DIRECTORIES.has(entry.name) || entry.name.startsWith('.')) continue;
        walk(path.join(directory, entry.name));
      } else if (entry.isFile() && (entry.name.endsWith('.md') || entry.name.endsWith('.mdx'))) {
        files.push(path.join(directory, entry.name));
      }
    }
  };
  walk(target);
  return files.sort();
}

export function summarizeMarkdown(target: string): MarkdownSummary {
  const files = listMarkdownFiles(target);
  let mermaidBlocks = 0;
  const summaries: MarkdownFileSummary[] = [];
  for (const file of files) {
    const text = readText(file);
    mermaidBlocks += (text.match(/```mermaid\b/g) ?? []).length;
    summaries.push({
      title: extractMarkdownTitle(file, text),
      path: file,
      sizeBytes: fs.statSync(file).size,
    });
  }
  return {
    totalFiles: summaries.length,
    files: summaries.slice(0, 250),
    mermaidBlocks,
  };
}

export function summarizeArchitecture(filePath: string): ArchitectureSummary {
  const raw = JSON.parse(readText(filePath)) as {
    schema_version?: string;
    generated_at?: string;
    provenance?: { commit_sha?: string | null };
    nodes?: Array<{
      id?: string;
      kind?: string;
      label?: string;
      trust_zone?: string;
      evidence?: unknown[];
    }>;
    edges?: Array<{ source?: string; target?: string; kind?: string }>;
  };
  const schemaVersion = raw.schema_version ?? '';
  if (!schemaVersion.startsWith('pc-sitemap.arch/')) {
    throw new Error(`Unsupported architecture schema: ${schemaVersion || 'missing'}`);
  }
  const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const edges = Array.isArray(raw.edges) ? raw.edges : [];
  const nodeKinds: Record<string, number> = {};
  const trustZones: Record<string, number> = {};
  const edgeKinds: Record<string, number> = {};
  let evidenceCount = 0;

  const nodeSummaries = nodes.map((node) => {
    const kind = node.kind ?? 'UNKNOWN';
    const trustZone = node.trust_zone ?? 'INTERNAL';
    const evidence = Array.isArray(node.evidence) ? node.evidence.length : 0;
    nodeKinds[kind] = (nodeKinds[kind] ?? 0) + 1;
    trustZones[trustZone] = (trustZones[trustZone] ?? 0) + 1;
    evidenceCount += evidence;
    return {
      id: node.id ?? '',
      kind,
      label: node.label ?? node.id ?? '',
      trustZone,
      evidenceCount: evidence,
    };
  });

  const edgeSummaries = edges.map((edge) => {
    const kind = edge.kind ?? 'UNKNOWN';
    edgeKinds[kind] = (edgeKinds[kind] ?? 0) + 1;
    return {
      source: edge.source ?? '',
      target: edge.target ?? '',
      kind,
    };
  });

  return {
    schemaVersion,
    generatedAt: raw.generated_at ?? null,
    commit: raw.provenance?.commit_sha ?? null,
    nodeCount: nodeSummaries.length,
    edgeCount: edgeSummaries.length,
    evidenceCount,
    nodeKinds,
    trustZones,
    edgeKinds,
    nodes: nodeSummaries.slice(0, 200),
    edges: edgeSummaries.slice(0, 200),
  };
}

export function summarizeOpenApi(filePath: string): OpenApiSummary {
  const parsed = parseYaml(readText(filePath)) as {
    info?: { title?: string; version?: string };
    paths?: Record<string, Record<string, { operationId?: string }>>;
  };
  const paths = parsed.paths ?? {};
  const operations: OpenApiOperationSummary[] = [];
  for (const [route, methods] of Object.entries(paths)) {
    for (const [method, operation] of Object.entries(methods ?? {})) {
      if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'].includes(method)) {
        continue;
      }
      operations.push({
        method: method.toUpperCase(),
        path: route,
        operationId: operation?.operationId ?? null,
      });
    }
  }
  return {
    title: parsed.info?.title ?? path.basename(filePath),
    version: parsed.info?.version ?? 'unknown',
    pathCount: Object.keys(paths).length,
    operationCount: operations.length,
    operations: operations.slice(0, 250),
  };
}

function extractAdrStatus(text: string): string {
  const match = text.match(/^-\s+\*\*Status(?::\*\*|\*\*:)\s*(.+)$/m);
  if (match) return match[1].trim().replace(/[*_`]/g, '');
  const plain = text.match(/^Status:\s*(.+)$/m);
  return plain?.[1]?.trim() ?? 'UNKNOWN';
}

export function summarizeAdrs(target: string): AdrSummary {
  const files = listMarkdownFiles(target).filter((file) => {
    const base = path.basename(file).toLowerCase();
    return !base.startsWith('index') && (base.startsWith('adr-') || base.includes('adr-'));
  });
  const records = files.map((file) => {
    const text = readText(file);
    const heading = text.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? path.basename(file);
    const id = heading.match(/^(ADR-[A-Z0-9-]+)/)?.[1] ?? path.basename(file, '.md');
    return {
      id,
      title: heading.replace(/^ADR-[A-Z0-9-]+:\s*/, ''),
      status: extractAdrStatus(text),
      path: file,
    };
  });
  return { total: records.length, records: records.slice(0, 250) };
}

function gitCommit(root: string): string | null {
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

export function buildRegistryProject(manifestPath: string): RegistryProject {
  const absoluteManifest = path.resolve(manifestPath);
  const root = path.dirname(absoluteManifest);
  const manifest = JSON.parse(readText(absoluteManifest)) as DocsManifest;
  if (manifest.schemaVersion !== '1.0') {
    throw new Error(`Unsupported manifest schemaVersion: ${manifest.schemaVersion}`);
  }
  if (!Array.isArray(manifest.sources) || manifest.sources.length === 0) {
    throw new Error('Manifest must declare at least one source.');
  }

  const sources: SourceSummary[] = [];
  let architecture: ArchitectureSummary | null = null;
  let markdown: MarkdownSummary | null = null;
  let openapi: OpenApiSummary | null = null;
  let adrs: AdrSummary | null = null;

  for (const source of manifest.sources) {
    const sourcePath = path.resolve(root, source.path);
    const summary: SourceSummary = {
      id: source.id,
      kind: source.kind,
      path: source.path,
      status: 'ok',
    };
    try {
      if (!fs.existsSync(sourcePath)) {
        summary.status = source.optional ? 'missing' : 'error';
        summary.detail = source.optional ? 'Optional source is not present.' : 'Required source is missing.';
        sources.push(summary);
        continue;
      }
      if (source.kind === 'markdown' || source.kind === 'mermaid') {
        const result = summarizeMarkdown(sourcePath);
        markdown = result;
        summary.counts = { files: result.totalFiles, mermaidBlocks: result.mermaidBlocks };
      } else if (source.kind === 'pc-sitemap-arch-ir') {
        architecture = summarizeArchitecture(sourcePath);
        summary.counts = {
          nodes: architecture.nodeCount,
          edges: architecture.edgeCount,
          evidence: architecture.evidenceCount,
        };
      } else if (source.kind === 'openapi') {
        openapi = summarizeOpenApi(sourcePath);
        summary.counts = {
          paths: openapi.pathCount,
          operations: openapi.operationCount,
        };
      } else if (source.kind === 'adr-register') {
        adrs = summarizeAdrs(sourcePath);
        summary.counts = { records: adrs.total };
      } else {
        summary.status = 'missing';
        summary.detail = `No adapter for source kind ${source.kind}.`;
      }
    } catch (error) {
      summary.status = 'error';
      summary.detail = error instanceof Error ? error.message : String(error);
    }
    sources.push(summary);
  }

  return {
    project: manifest.project,
    root,
    manifestPath: absoluteManifest,
    generatedAt: new Date().toISOString(),
    commit: gitCommit(root) ?? manifest.project.commit ?? null,
    entrypoints: manifest.entrypoints ?? {},
    links: manifest.links,
    sources,
    architecture,
    markdown,
    openapi,
    adrs,
  };
}

export function buildRegistry(manifestPaths: string[]): RegistryDocument {
  const projects = manifestPaths.map(buildRegistryProject);
  const unique = new Map(projects.map((project) => [project.project.id, project]));
  return {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    projects: [...unique.values()].sort((a, b) => a.project.id.localeCompare(b.project.id)),
  };
}

export function writeRegistry(
  registry: RegistryDocument,
  outPath: string,
  modulePath?: string,
): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(registry, null, 2)}\n`);
  if (modulePath) {
    fs.mkdirSync(path.dirname(modulePath), { recursive: true });
    const clientRegistry: RegistryDocument = {
      ...registry,
      projects: registry.projects.map((project) => ({
        ...project,
        root: '.',
        manifestPath: 'docs.manifest.json',
      })),
    };
    fs.writeFileSync(
      modulePath,
      `// Generated by scripts/register-docs.ts. Do not hand-edit.\n` +
        `import type { RegistryDocument } from '../server/registry';\n\n` +
        `export const GENERATED_REGISTRY: RegistryDocument = ${JSON.stringify(clientRegistry, null, 2)};\n`,
    );
  }
}

export function loadRegistry(filePath: string): RegistryDocument | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(readText(filePath)) as RegistryDocument;
  } catch {
    return null;
  }
}
