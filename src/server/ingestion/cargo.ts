/**
 * Cargo documentation ingestion adapter.
 * Parses target/doc crate index (rustdoc JSON output).
 */
import fs from 'node:fs';
import path from 'node:path';
import type {
  IngestionAdapter,
  IngestionResult,
  CargoDocIndex,
  CargoDocItem,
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

function findRustdocJson(root: string): string | null {
  // Look for rustdoc JSON output in common locations
  const candidates = [
    path.join(root, 'target', 'doc', '*.json'),
    path.join(root, 'target', 'debug', 'doc', '*.json'),
    path.join(root, 'target', 'release', 'doc', '*.json'),
  ];

  for (const pattern of candidates) {
    const dir = path.dirname(pattern);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
    for (const file of files) {
      const fullPath = path.join(dir, file);
      try {
        const content = fs.readFileSync(fullPath, 'utf8');
        const parsed = JSON.parse(content);
        if (parsed.crate && parsed.items) {
          return fullPath;
        }
      } catch {
        // Not valid rustdoc JSON
      }
    }
  }
  return null;
}

function parseRustdocJson(filePath: string): CargoDocIndex | null {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(content) as CargoDocIndex;
  } catch {
    return null;
  }
}

function extractItemSignature(item: CargoDocItem): string {
  if (item.signature) return item.signature;
  if (item.kind === 'fn' && item.docs) {
    const match = item.docs.match(/^fn\s+(\w+)\s*\([^)]*\)/);
    if (match) return match[0];
  }
  return '';
}

function buildDocFromCargoItem(
  item: CargoDocItem,
  projectId: string,
  projectVersion: string,
  crateName: string
): DocPage {
  const docId = `${projectId}-${slugify(item.id)}`;
  const signature = extractItemSignature(item);
  const kindLabel = item.kind.charAt(0).toUpperCase() + item.kind.slice(1);
  const title = `${kindLabel} ${item.name}`;
  const summary = item.docs?.split('\n')[0]?.slice(0, 260) || `${kindLabel} ${item.path}`;

  const stability = item.stability || 'stable';
  const feature = item.feature ? ` (feature: ${item.feature})` : '';
  const stabilityBadge = stability === 'stable' ? '' :
    stability === 'unstable' ? ' [Unstable]' : ` [Feature-gated${feature}]`;

  const body = [
    item.docs || '',
    '',
    `**Path:** \`${item.path}\``,
    `**Kind:** ${item.kind}${stabilityBadge}`,
    signature ? `**Signature:** \`${signature}\`` : '',
  ].filter(Boolean).join('\n');

  const sections: DocSection[] = [{
    id: slugify(title),
    heading: title,
    body,
    cargoSymbols: [{
      kind: item.kind as NonNullable<DocSection['cargoSymbols']>[0]['kind'],
      signature,
      stability: stability.charAt(0).toUpperCase() + stability.slice(1) as 'Stable' | 'Unstable' | 'Feature-gated',
      featureFlag: item.feature,
      description: item.docs || '',
      methods: item.items?.map(child => ({
        signature: extractItemSignature(child),
        summary: child.docs?.split('\n')[0]?.slice(0, 200) || '',
      })) || [],
      sourceSnippet: signature,
    }],
  }];

  // Add child items as subsections
  if (item.items && item.items.length > 0) {
    for (const child of item.items.slice(0, 20)) {
      const childSig = extractItemSignature(child);
      sections.push({
        id: slugify(`${title}-${child.name}`),
        heading: `${child.kind} ${child.name}`,
        body: [
          child.docs || '',
          '',
          `**Path:** \`${child.path}\``,
          childSig ? `**Signature:** \`${childSig}\`` : '',
        ].filter(Boolean).join('\n'),
        cargoSymbols: [{
          kind: child.kind as NonNullable<DocSection['cargoSymbols']>[0]['kind'],
          signature: childSig,
          stability: (child.stability || 'stable').charAt(0).toUpperCase() + (child.stability || 'stable').slice(1) as 'Stable' | 'Unstable' | 'Feature-gated',
          featureFlag: child.feature,
          description: child.docs || '',
          sourceSnippet: childSig,
        }],
      });
    }
  }

  return {
    id: docId,
    projectId,
    engine: 'cargo',
    category: 'Reference',
    title,
    path: `target/doc/${item.id}.json`,
    readTimeMin: 1,
    symbols: [item.name, ...(item.items?.map(i => i.name) || [])],
    tags: ['cargo', crateName, item.kind, stability],
    outboundRefs: [],
    sensitivity: 'public',
    snapshots: {
      [projectVersion]: {
        version: projectVersion,
        updatedAt: new Date().toISOString().slice(0, 10),
        commitSha: 'cargo-import',
        summary: `${summary}${stabilityBadge}`,
        sections,
        rawSource: body,
        rawFormat: 'rs',
      },
    },
  };
}

function collectAllItems(index: CargoDocIndex): CargoDocItem[] {
  const items: CargoDocItem[] = [];

  const collect = (item: CargoDocItem) => {
    items.push(item);
    if (item.items) {
      for (const child of item.items) collect(child);
    }
  };

  for (const item of index.items) collect(item);
  return items;
}

export const cargoAdapter: IngestionAdapter = {
  engine: 'cargo',
  name: 'Cargo (target/doc crate index)',

  detect(root: string): boolean {
    return findRustdocJson(root) !== null;
  },

  async ingest(root: string, projectId: string): Promise<IngestionResult> {
    const warnings: string[] = [];
    const docs: DocPage[] = [];
    const diagrams: DiagramItem[] = [];

    const rustdocPath = findRustdocJson(root);
    if (!rustdocPath) {
      warnings.push('No rustdoc JSON output found in target/doc');
      return { project: {}, docs, diagrams, warnings };
    }

    const index = parseRustdocJson(rustdocPath);
    if (!index) {
      warnings.push('Failed to parse rustdoc JSON');
      return { project: {}, docs, diagrams, warnings };
    }

    const projectVersion = index.version || 'v1.0.0';
    const crateName = index.crate || projectId;

    const allItems = collectAllItems(index);
    const publicItems = allItems.filter(item => {
      // Filter to public items only (those without private/internal paths)
      const segments = item.path.split('::');
      const isPrivate = segments.some(seg => seg.startsWith('_') || seg === 'internal');
      return !isPrivate || item.kind === 'module';
    });

    for (const item of publicItems.slice(0, 500)) { // Limit to 500 items
      try {
        const doc = buildDocFromCargoItem(item, projectId, projectVersion, crateName);
        docs.push(doc);
      } catch (err) {
        warnings.push(`Failed to process ${item.path}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // Build module hierarchy diagram
    const modules = allItems.filter(i => i.kind === 'module');
    if (modules.length > 0) {
      let mermaidCode = 'graph TD\n';
      for (const mod of modules.slice(0, 30)) {
        const modId = slugify(mod.id);
        mermaidCode += `  ${modId}["${mod.name}"]\n`;
        const parent = mod.path.split('::').slice(0, -1).join('::');
        if (parent && parent !== crateName) {
          const parentId = slugify(parent);
          mermaidCode += `  ${parentId} --> ${modId}\n`;
        }
      }
      diagrams.push({
        id: `${projectId}-module-hierarchy`,
        title: `${crateName} Module Hierarchy`,
        projectId,
        kind: 'architecture',
        version: projectVersion,
        description: 'Auto-generated module hierarchy from rustdoc',
        updatedAt: new Date().toISOString().slice(0, 10),
        mermaidCode,
        linkedDocIds: docs.filter(d => d.tags.includes('module')).slice(0, 10).map(d => d.id),
        tags: ['cargo', 'modules', 'architecture'],
      });
    }

    const project: Partial<ProjectRepo> = {
      id: projectId,
      name: crateName,
      slug: `cargo/${projectId}`,
      engine: 'cargo',
      language: 'Rust',
      repositoryUrl: '',
      defaultBranch: 'main',
      description: `Cargo documentation for ${crateName} ${projectVersion}`,
      maintainers: ['Cargo Import'],
      versions: [{
        version: projectVersion,
        releasedAt: new Date().toISOString().slice(0, 10),
        status: 'latest',
        commitSha: 'import',
        docCoverage: Math.min(100, Math.round((publicItems.length / allItems.length) * 100)),
        breakingChanges: 0,
      }],
      latestVersion: projectVersion,
      modulesTracked: modules.length,
      lastSyncedAt: `${new Date().toISOString().slice(0, 10)} 00:00 UTC`,
    };

    return { project, docs, diagrams, warnings };
  },
};