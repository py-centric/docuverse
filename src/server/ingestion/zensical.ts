/**
 * Zensical documentation ingestion adapter.
 * Parses zensical.toml and site/ manifest.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseToml } from '@iarna/toml';
import { parse as parseYaml } from 'yaml';
import type {
  IngestionAdapter,
  IngestionResult,
  ZensicalManifest,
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

function parseMarkdownSections(markdown: string): { sections: DocSection[]; mermaidBlocks: string[] } {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const sections: DocSection[] = [];
  const mermaidBlocks: string[] = [];
  const usedIds = new Set<string>();

  let currentHeading = '';
  let currentLines: string[] = [];
  let inFence = false;
  let fenceContent: string[] = [];

  const flushSection = () => {
    if (!currentHeading && currentLines.length === 0) return;
    const heading = currentHeading || 'Overview';
    const sectionId = slugify(heading);
    let candidate = sectionId;
    let index = 2;
    while (usedIds.has(candidate)) {
      candidate = `${sectionId}-${index}`;
      index++;
    }
    usedIds.add(candidate);

    const body = currentLines.join('\n').trim();
    sections.push({
      id: candidate,
      heading,
      body,
      mermaidCode: mermaidBlocks.length > 0 ? mermaidBlocks[mermaidBlocks.length - 1] : undefined,
      mermaidTitle: mermaidBlocks.length > 0 ? heading : undefined,
    });
    currentHeading = '';
    currentLines = [];
  };

  for (const line of lines) {
    if (/^```mermaid\s*$/i.test(line.trim())) {
      inFence = true;
      fenceContent = [];
      continue;
    }
    if (inFence && /^```\s*$/.test(line.trim())) {
      inFence = false;
      const code = fenceContent.join('\n').trim();
      if (code) mermaidBlocks.push(code);
      continue;
    }
    if (inFence) {
      fenceContent.push(line);
      continue;
    }

    const h2Match = line.match(/^##\s+(.+)$/);
    if (h2Match) {
      flushSection();
      currentHeading = h2Match[1].trim();
      continue;
    }

    const h3Match = line.match(/^###\s+(.+)$/);
    if (h3Match) {
      // Treat H3 as part of current section body
    }

    currentLines.push(line);
  }
  flushSection();

  return { sections, mermaidBlocks };
}

function loadZensicalManifest(root: string): ZensicalManifest | null {
  const manifestPath = path.join(root, 'zensical.toml');
  if (!fs.existsSync(manifestPath)) return null;

  try {
    const content = fs.readFileSync(manifestPath, 'utf8');
    return parseToml(content) as unknown as ZensicalManifest;
  } catch {
    return null;
  }
}

function loadSiteManifest(root: string): { navigation: Array<{ title: string; path: string; children?: Array<{ title: string; path: string }> }> } | null {
  const sitePath = path.join(root, 'site', 'manifest.json');
  if (!fs.existsSync(sitePath)) return null;

  try {
    const content = fs.readFileSync(sitePath, 'utf8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function findMarkdownFiles(dir: string): string[] {
  const files: string[] = [];
  if (!fs.existsSync(dir)) return files;

  const walk = (directory: string) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
          walk(fullPath);
        }
      } else if (entry.isFile() && (entry.name.endsWith('.md') || entry.name.endsWith('.mdx'))) {
        files.push(fullPath);
      }
    }
  };
  walk(dir);
  return files.sort();
}

function buildDocFromMarkdown(
  filePath: string,
  projectId: string,
  projectVersion: string,
  root: string,
  navigation: Array<{ title: string; path: string }>
): DocPage {
  const content = fs.readFileSync(filePath, 'utf8');
  const stat = fs.statSync(filePath);
  const relativePath = path.relative(root, filePath);

  // Extract frontmatter
  let frontmatter: Record<string, unknown> = {};
  let body = content;
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
  if (fmMatch) {
    try {
      frontmatter = parseYaml(fmMatch[1]) as Record<string, unknown>;
      body = content.slice(fmMatch[0].length);
    } catch {
      // Ignore frontmatter parse errors
    }
  }

  const title = (frontmatter.title as string) ||
    body.match(/^#\s+(.+)$/m)?.[1]?.trim() ||
    path.basename(filePath, '.md');

  const category = (frontmatter.category as string) || 'Guide';
  const tags = Array.isArray(frontmatter.tags) ? frontmatter.tags as string[] : [];
  const summary = (frontmatter.summary as string) ||
    body.replace(/```[\s\S]*?```/g, '').split('\n\n')[0]?.slice(0, 260) || '';

  const { sections, mermaidBlocks } = parseMarkdownSections(body);
  const symbols = Array.from(new Set([
    ...(Array.isArray(frontmatter.symbols) ? frontmatter.symbols as string[] : []),
    ...sections.flatMap(s => s.sphinxMembers?.map(m => m.qualifiedName) || []),
  ]));

  const wordCount = body.split(/\s+/).filter(Boolean).length;
  const updatedAt = toIsoDate(frontmatter.updated, stat.mtime.toISOString().slice(0, 10));
  const docId = `${projectId}-${slugify((frontmatter.id as string) || path.basename(filePath, '.md'))}`;

  // Add mermaid blocks as separate diagram sections
  for (let i = 1; i < mermaidBlocks.length; i++) {
    sections.push({
      id: `${slugify(title)}-diagram-${i + 1}`,
      heading: `${title} Diagram ${i + 1}`,
      body: '',
      mermaidCode: mermaidBlocks[i],
      mermaidTitle: `${title} Diagram ${i + 1}`,
    });
  }

  return {
    id: docId,
    projectId,
    engine: 'zensical',
    category,
    title,
    path: relativePath,
    readTimeMin: Math.max(1, Math.round(wordCount / 200)),
    symbols,
    tags: ['zensical', ...tags],
    outboundRefs: [],
    sensitivity: (frontmatter.sensitivity as 'public' | 'internal') === 'public' ? 'public' : 'internal',
    snapshots: {
      [projectVersion]: {
        version: projectVersion,
        updatedAt,
        commitSha: (frontmatter.commit as string) || 'zensical-import',
        summary,
        versionNotice: (frontmatter.sensitivity as string) === 'internal'
          ? 'Internal document. Do not redistribute without approval.'
          : undefined,
        sections,
        rawSource: body.trim(),
        rawFormat: 'md',
      },
    },
  };
}

export const zensicalAdapter: IngestionAdapter = {
  engine: 'zensical',
  name: 'Zensical (zensical.toml / site/)',

  detect(root: string): boolean {
    return fs.existsSync(path.join(root, 'zensical.toml')) ||
      fs.existsSync(path.join(root, 'site', 'manifest.json'));
  },

  async ingest(root: string, projectId: string): Promise<IngestionResult> {
    const warnings: string[] = [];
    const docs: DocPage[] = [];
    const diagrams: DiagramItem[] = [];

    const manifest = loadZensicalManifest(root);
    const siteManifest = loadSiteManifest(root);

    if (!manifest && !siteManifest) {
      warnings.push('No zensical.toml or site/manifest.json found');
    }

    const projectVersion = manifest?.project?.version || 'v1.0.0';
    const projectName = manifest?.project?.name || projectId;

    // Find all markdown files
    const markdownDirs = ['content', 'docs', 'site', 'pages', '.'].map(d => path.join(root, d));
    let allFiles: string[] = [];
    for (const dir of markdownDirs) {
      allFiles = allFiles.concat(findMarkdownFiles(dir));
    }
    // Deduplicate
    allFiles = [...new Set(allFiles)];

    if (allFiles.length === 0) {
      warnings.push('No markdown files found');
    }

    const navItems = siteManifest?.navigation || [];
    const flatNav = navItems.flatMap(item => [
      { title: item.title, path: item.path },
      ...(item.children || []).map(c => ({ title: c.title, path: c.path }))
    ]);

    for (const file of allFiles) {
      try {
        const doc = buildDocFromMarkdown(file, projectId, projectVersion, root, flatNav);
        docs.push(doc);
        // Extract mermaid diagrams
        const content = fs.readFileSync(file, 'utf8');
        const mermaidMatches = content.match(/```mermaid\n([\s\S]*?)\n```/g);
        if (mermaidMatches) {
          for (let i = 0; i < mermaidMatches.length; i++) {
            const code = mermaidMatches[i].replace(/^```mermaid\n|```$/g, '').trim();
            diagrams.push({
              id: `${doc.id}-diagram-${i + 1}`,
              title: `${doc.title}${mermaidMatches.length > 1 ? ` Diagram ${i + 1}` : ''}`,
              projectId,
              kind: 'architecture',
              version: projectVersion,
              description: doc.snapshots[projectVersion]?.summary || '',
              updatedAt: doc.snapshots[projectVersion]?.updatedAt || '',
              mermaidCode: code,
              linkedDocIds: [doc.id],
              tags: doc.tags,
            });
          }
        }
      } catch (err) {
        warnings.push(`Failed to process ${file}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const project: Partial<ProjectRepo> = {
      id: projectId,
      name: projectName,
      slug: `zensical/${projectId}`,
      engine: 'zensical',
      language: manifest?.project?.language || 'TypeScript',
      repositoryUrl: manifest?.project?.repositoryUrl || '',
      defaultBranch: manifest?.project?.defaultBranch || 'main',
      description: manifest?.project?.description || `Zensical documentation for ${projectName}`,
      maintainers: Array.isArray(manifest?.project?.maintainers)
        ? manifest.project.maintainers
        : ['Zensical Import'],
      versions: [{
        version: projectVersion,
        releasedAt: toIsoDate(manifest?.project?.version, new Date().toISOString().slice(0, 10)),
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