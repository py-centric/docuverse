/**
 * Sphinx documentation ingestion adapter.
 * Parses objects.inv and HTML index metadata.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import type {
  IngestionAdapter,
  IngestionResult,
  SphinxInventoryEntry,
} from './types';
import type { DocPage, DocSection, ProjectRepo, ProjectVersion, DiagramItem } from '../../types/docs';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function toIsoDate(value: unknown, fallback: string): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  return fallback;
}

function parseObjectsInv(content: string): SphinxInventoryEntry[] {
  const lines = content.split('\n');
  const entries: SphinxInventoryEntry[] = [];
  let inData = false;

  for (const line of lines) {
    if (line.startsWith('#')) continue;
    if (!inData && line.trim() === '') {
      inData = true;
      continue;
    }
    if (!inData) continue;

    const parts = line.trim().split(/\s+/);
    if (parts.length >= 5) {
      const [name, type, version, path, displayName] = parts;
      entries.push({
        name,
        type,
        version: version || '1.0.0',
        path: path || '',
        displayName: displayName || name,
      });
    }
  }
  return entries;
}

function parseHtmlIndex(html: string): { title: string; description: string } {
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const descMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i);
  return {
    title: titleMatch?.[1]?.trim() || 'Sphinx Documentation',
    description: descMatch?.[1]?.trim() || '',
  };
}

function extractSymbolsFromRst(content: string): string[] {
  const symbols: string[] = [];
  const patterns = [
    /^\.\.\s+(class|function|method|attribute|module)::\s+(\S+)/gim,
    /^:py:(class|func|meth|attr|mod):\s*`([^`]+)`/gim,
    /^\.\.\s+py:(class|function|method|attribute|module)::\s+(\S+)/gim,
    /<dt[^>]*id=["']([^"']+)["']/gim, // HTML definition list items
    /<h1[^>]*>class\s+(\w+)/gim, // Class headings
    /<h1[^>]*>function\s+(\w+)/gim, // Function headings
  ];

  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(content)) !== null) {
      if (match[1] || match[2]) symbols.push(match[1] || match[2]);
    }
  }
  return [...new Set(symbols)];
}

function buildDocFromEntry(
  entry: SphinxInventoryEntry,
  projectId: string,
  projectVersion: string,
  root: string
): DocPage | null {
  const fullPath = path.join(root, entry.path);
  if (!fs.existsSync(fullPath)) return null;

  const stat = fs.statSync(fullPath);
  let content = '';
  let sections: DocSection[] = [];
  let symbols: string[] = [];

  if (fullPath.endsWith('.html')) {
    content = fs.readFileSync(fullPath, 'utf8');
    const { title, description } = parseHtmlIndex(content);
    symbols = extractSymbolsFromRst(content);
    sections = [
      {
        id: slugify(title),
        heading: title,
        body: description,
        sphinxMembers: symbols.map((s) => ({
          directive: 'function',
          qualifiedName: s,
          signature: '',
          summary: '',
          params: [],
        })),
      },
    ];
  } else if (fullPath.endsWith('.rst')) {
    content = fs.readFileSync(fullPath, 'utf8');
    const titleMatch = content.match(/^([=\-~*])\1+\s*$/m);
    const title = titleMatch ? content.slice(0, titleMatch.index).trim() : entry.displayName;
    symbols = extractSymbolsFromRst(content);
    sections = [
      {
        id: slugify(title),
        heading: title,
        body: content.slice(0, 5000),
        sphinxMembers: symbols.map((s) => ({
          directive: 'function',
          qualifiedName: s,
          signature: '',
          summary: '',
          params: [],
        })),
      },
    ];
  } else {
    return null;
  }

  const docId = `${projectId}-${slugify(entry.name)}`;
  const updatedAt = toIsoDate(stat.mtime, new Date().toISOString().slice(0, 10));

  return {
    id: docId,
    projectId,
    engine: 'sphinx',
    category: 'Reference',
    title: entry.displayName,
    path: path.relative(root, fullPath),
    readTimeMin: Math.max(1, Math.round(content.length / 2000)),
    symbols,
    tags: ['sphinx', entry.type],
    outboundRefs: [],
    sensitivity: 'public',
    snapshots: {
      [projectVersion]: {
        version: projectVersion,
        updatedAt,
        commitSha: 'sphinx-import',
        summary: entry.displayName,
        sections,
        rawSource: content.slice(0, 10000),
        rawFormat: 'rst',
      },
    },
  };
}

export const sphinxAdapter: IngestionAdapter = {
  engine: 'sphinx',
  name: 'Sphinx (objects.inv / HTML)',

  detect(root: string): boolean {
    return fs.existsSync(path.join(root, 'objects.inv')) ||
      fs.existsSync(path.join(root, 'index.html'));
  },

  async ingest(root: string, projectId: string): Promise<IngestionResult> {
    const warnings: string[] = [];
    const docs: DocPage[] = [];
    const diagrams: DiagramItem[] = [];

    const objectsInvPath = path.join(root, 'objects.inv');
    let entries: SphinxInventoryEntry[] = [];

    if (fs.existsSync(objectsInvPath)) {
      const content = fs.readFileSync(objectsInvPath, 'utf8');
      entries = parseObjectsInv(content);
    } else {
      warnings.push('No objects.inv found; falling back to HTML index');
      const indexPath = path.join(root, 'index.html');
      if (fs.existsSync(indexPath)) {
        const html = fs.readFileSync(indexPath, 'utf8');
        const { title } = parseHtmlIndex(html);
        entries = [{
          name: 'index',
          type: 'page',
          version: '1.0.0',
          path: 'index.html',
          displayName: title,
        }];
      }
    }

    const projectVersion = 'v1.0.0';
    let processed = 0;
    for (const entry of entries) {
      const doc = buildDocFromEntry(entry, projectId, projectVersion, root);
      if (doc) {
        docs.push(doc);
        processed++;
      }
    }

    if (processed === 0 && entries.length > 0) {
      warnings.push('No documents could be loaded from inventory entries');
    }

    const project: Partial<ProjectRepo> = {
      id: projectId,
      name: projectId,
      slug: `sphinx/${projectId}`,
      engine: 'sphinx',
      language: 'Python',
      repositoryUrl: '',
      defaultBranch: 'main',
      description: `Sphinx documentation imported from ${root}`,
      maintainers: ['Sphinx Import'],
      versions: [{
        version: projectVersion,
        releasedAt: new Date().toISOString().slice(0, 10),
        status: 'latest',
        commitSha: 'import',
        docCoverage: 100,
        breakingChanges: 0,
      }],
      latestVersion: projectVersion,
      modulesTracked: docs.length,
      lastSyncedAt: `${new Date().toISOString().slice(0, 10)} 00:00 UTC`,
    };

    return { project, docs, diagrams, warnings };
  },
};