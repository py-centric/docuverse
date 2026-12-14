import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import {
  detectEngine,
  ingestExternalDocs,
  type IngestionResult,
} from './ingestion';
import type {
  DiagramItem,
  DocPage,
  DocSection,
  DocSubsection,
  ProjectRepo,
  ProjectVersion,
} from '../types/docs';

export interface ContentBundle {
  projects: ProjectRepo[];
  docs: DocPage[];
  diagrams: DiagramItem[];
  generatedAt: string;
}

interface ProjectFrontmatter {
  id?: string;
  name?: string;
  slug?: string;
  engine?: ProjectRepo['engine'];
  language?: string;
  repositoryUrl?: string;
  defaultBranch?: string;
  description?: string;
  maintainers?: string[];
  version?: string;
  releasedAt?: string;
  versions?: ProjectVersion[];
  modulesTracked?: number;
  docCoverage?: number;
  lastSyncedAt?: string;
}

interface DocFrontmatter {
  id?: string;
  title?: string;
  category?: string;
  tags?: string[];
  summary?: string;
  order?: number;
  version?: string;
  updated?: string;
  commit?: string;
  symbols?: string[];
  diagramKind?: DiagramItem['kind'];
  diagramTitle?: string;
  sensitivity?: 'internal' | 'public';
}

const CONTENT_DIR = path.resolve(process.cwd(), 'content');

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

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function uniqueId(base: string, used: Set<string>): string {
  const cleaned = base || 'section';
  let candidate = cleaned;
  let index = 2;
  while (used.has(candidate)) {
    candidate = `${cleaned}-${index}`;
    index += 1;
  }
  used.add(candidate);
  return candidate;
}

function stripMarkdown(value: string): string {
  return value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstParagraph(value: string): string {
  const cleaned = value
    .replace(/```[\s\S]*?```/g, '')
    .split(/\n\s*\n/)
    .map((chunk) => stripMarkdown(chunk))
    .find((chunk) => chunk.length > 0);
  return cleaned ?? '';
}

function countWords(value: string): number {
  return stripMarkdown(value).split(/\s+/).filter(Boolean).length;
}

interface ParsedSections {
  sections: DocSection[];
  mermaidBlocks: { heading: string; code: string }[];
}

interface BlockBuilder {
  heading: string;
  lines: string[];
  subsections: { heading: string; lines: string[] }[];
  mermaid: string[];
}

function extractMermaid(lines: string[], target: string[]): string[] {
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^```mermaid\s*$/i.test(line.trim())) {
      const block: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        block.push(lines[i]);
        i += 1;
      }
      target.push(block.join('\n').trim());
      continue;
    }
    kept.push(line);
  }
  return kept;
}

function finalizeSection(builder: BlockBuilder, usedIds: Set<string>, mermaidBlocks: { heading: string; code: string }[]): DocSection[] {
  const sectionId = uniqueId(slugify(builder.heading), usedIds);
  const subsectionUsed = new Set<string>();
  const bodyLines = extractMermaid(builder.lines, builder.mermaid);
  const subsections: DocSubsection[] = builder.subsections.map((sub) => {
    const subMermaid: string[] = [];
    const subLines = extractMermaid(sub.lines, subMermaid);
    if (subMermaid.length > 0) {
      mermaidBlocks.push({ heading: `${builder.heading} - ${sub.heading}`, code: subMermaid[0] });
    }
    return {
      id: uniqueId(slugify(sub.heading), subsectionUsed),
      heading: sub.heading,
      body: subLines.join('\n').trim(),
    };
  });

  const sections: DocSection[] = [
    {
      id: sectionId,
      heading: builder.heading,
      body: bodyLines.join('\n').trim(),
      subsections: subsections.length > 0 ? subsections : undefined,
      mermaidCode: builder.mermaid[0],
      mermaidTitle: builder.mermaid[0] ? builder.heading : undefined,
    },
  ];

  if (builder.mermaid.length > 0) {
    for (const code of builder.mermaid) {
      mermaidBlocks.push({ heading: builder.heading, code });
    }
  }

  // Extra mermaid blocks become their own sections so the renderer shows all diagrams.
  for (let i = 1; i < builder.mermaid.length; i += 1) {
    sections.push({
      id: uniqueId(`${sectionId}-diagram-${i + 1}`, usedIds),
      heading: `${builder.heading} diagram ${i + 1}`,
      body: '',
      mermaidCode: builder.mermaid[i],
      mermaidTitle: `${builder.heading} diagram ${i + 1}`,
    });
  }

  return sections;
}

export function parseMarkdownSections(markdown: string): ParsedSections {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const usedIds = new Set<string>();
  const mermaidBlocks: { heading: string; code: string }[] = [];
  const sections: DocSection[] = [];

  let current: BlockBuilder | null = null;
  let currentSub: { heading: string; lines: string[] } | null = null;
  let inFence = false;
  let preamble: string[] = [];

  const flush = () => {
    if (!current) return;
    if (currentSub) {
      current.subsections.push(currentSub);
      currentSub = null;
    }
    sections.push(...finalizeSection(current, usedIds, mermaidBlocks));
    current = null;
  };

  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      if (currentSub) currentSub.lines.push(line);
      else if (current) current.lines.push(line);
      else preamble.push(line);
      continue;
    }

    if (!inFence && /^##\s+/.test(line)) {
      flush();
      current = { heading: line.replace(/^##\s+/, '').trim(), lines: [], subsections: [], mermaid: [] };
      continue;
    }

    if (!inFence && /^###\s+/.test(line)) {
      if (!current) {
        current = { heading: 'Overview', lines: [], subsections: [], mermaid: [] };
      }
      if (currentSub) current.subsections.push(currentSub);
      currentSub = { heading: line.replace(/^###\s+/, '').trim(), lines: [] };
      continue;
    }

    if (currentSub) currentSub.lines.push(line);
    else if (current) current.lines.push(line);
    else preamble.push(line);
  }
  flush();

  const preambleBody = preamble.filter((line) => !/^#\s+/.test(line.trim()));
  if (preambleBody.join('\n').trim()) {
    const builder: BlockBuilder = {
      heading: 'Overview',
      lines: preambleBody,
      subsections: [],
      mermaid: [],
    };
    sections.unshift(...finalizeSection(builder, usedIds, mermaidBlocks));
  }

  return { sections, mermaidBlocks };
}

function readFrontmatter<T>(filePath: string): { data: T; content: string; mtime: Date } {
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = matter(raw);
  return {
    data: parsed.data as T,
    content: parsed.content,
    mtime: fs.statSync(filePath).mtime,
  };
}

function listMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listMarkdownFiles(fullPath));
    } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

interface ExternalProjectConfig {
  id: string;
  name?: string;
  root: string;
  engine?: 'sphinx' | 'zensical' | 'cargo' | 'openapi';
}

const EXTERNAL_PROJECTS: ExternalProjectConfig[] = [
  // Example external projects - configure via environment or config file
  // { id: 'numpy', root: '/path/to/numpy/docs/build/html', engine: 'sphinx' },
  // { id: 'tokio', root: '/path/to/tokio', engine: 'cargo' },
  // { id: 'stripe-api', root: '/path/to/stripe-openapi', engine: 'openapi' },
];

async function loadExternalContent(root = CONTENT_DIR): Promise<{
  projects: ProjectRepo[];
  docs: DocPage[];
  diagrams: DiagramItem[];
  latestDate: string;
}> {
  const projects: ProjectRepo[] = [];
  const docs: DocPage[] = [];
  const diagrams: DiagramItem[] = [];
  let latestDate = '1970-01-01';

  for (const extProject of EXTERNAL_PROJECTS) {
    const projectRoot = path.isAbsolute(extProject.root)
      ? extProject.root
      : path.resolve(root, 'external', extProject.root);
    if (!fs.existsSync(projectRoot)) continue;

    try {
      const result: IngestionResult = await ingestExternalDocs(
        projectRoot,
        extProject.id,
        extProject.engine
      );

      if (result.project && Object.keys(result.project).length > 0) {
        const projectVersion = (result.project as Partial<ProjectRepo>).latestVersion || 'v1.0.0';
        const project: ProjectRepo = {
          id: extProject.id,
          name: (result.project.name as string) || extProject.name || extProject.id,
          slug: (result.project.slug as string) || `${extProject.engine || 'external'}/${extProject.id}`,
          engine: (result.project.engine as ProjectRepo['engine']) || extProject.engine || 'zensical',
          language: (result.project.language as string) || 'Unknown',
          repositoryUrl: (result.project.repositoryUrl as string) || '',
          defaultBranch: (result.project.defaultBranch as string) || 'main',
          description: (result.project.description as string) || `External ${extProject.engine || 'documentation'} for ${extProject.id}`,
          maintainers: (result.project.maintainers as string[]) || ['External Import'],
          versions: (result.project.versions as ProjectVersion[]) || [{
            version: projectVersion,
            releasedAt: new Date().toISOString().slice(0, 10),
            status: 'latest',
            commitSha: 'import',
            docCoverage: 100,
            breakingChanges: 0,
          }],
          latestVersion: projectVersion,
          modulesTracked: (result.project.modulesTracked as number) || result.docs.length,
          lastSyncedAt: (result.project.lastSyncedAt as string) || `${new Date().toISOString().slice(0, 10)} 00:00 UTC`,
        };
        projects.push(project);

        for (const doc of result.docs as DocPage[]) {
          docs.push(doc);
          const docUpdated = Object.values(doc.snapshots)[0]?.updatedAt;
          if (docUpdated) latestDate = [latestDate, docUpdated].sort().at(-1) ?? latestDate;
        }

        for (const diagram of result.diagrams as DiagramItem[]) {
          diagrams.push(diagram);
          if (diagram.updatedAt) latestDate = [latestDate, diagram.updatedAt].sort().at(-1) ?? latestDate;
        }

        if (result.warnings.length > 0) {
          console.warn(`[${extProject.id}] Warnings:`, result.warnings.join('; '));
        }
      }
    } catch (err) {
      console.error(`Failed to ingest external project ${extProject.id}:`, err);
    }
  }

  return { projects, docs, diagrams, latestDate };
}

export function loadContent(root = CONTENT_DIR): ContentBundle {
  const projectsRoot = path.join(root, 'projects');
  const projectDirs = fs.existsSync(projectsRoot)
    ? fs
        .readdirSync(projectsRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(projectsRoot, entry.name))
    : [];

  const projects: ProjectRepo[] = [];
  const docs: DocPage[] = [];
  const diagrams: DiagramItem[] = [];
  let latestDate = '1970-01-01';

  for (const projectDir of projectDirs) {
    const projectFile = path.join(projectDir, 'project.md');
    const folderId = path.basename(projectDir);
    const projectParsed = fs.existsSync(projectFile)
      ? readFrontmatter<ProjectFrontmatter>(projectFile)
      : { data: {} as ProjectFrontmatter, content: '', mtime: new Date() };
    const data = projectParsed.data;
    const projectId = data.id ?? folderId;
    const version = data.version ?? 'v1.0.0';
    const docFiles = listMarkdownFiles(projectDir).filter((file) => path.basename(file) !== 'project.md');

    const releasedAt = toIsoDate(
      data.releasedAt,
      new Date(projectParsed.mtime).toISOString().slice(0, 10)
    );
    const versions: ProjectVersion[] =
      Array.isArray(data.versions) && data.versions.length > 0
        ? data.versions
        : [
            {
              version,
              releasedAt,
              status: 'latest',
              commitSha: process.env.GIT_COMMIT?.slice(0, 7) ?? 'local',
              docCoverage: data.docCoverage ?? 100,
              breakingChanges: 0,
            },
          ];

    const project: ProjectRepo = {
      id: projectId,
      name: data.name ?? projectId,
      slug: data.slug ?? `pycentric/${projectId}`,
      engine: data.engine ?? 'zensical',
      language: data.language ?? 'TypeScript',
      repositoryUrl: data.repositoryUrl ?? '',
      defaultBranch: data.defaultBranch ?? 'main',
      description: data.description ?? '',
      maintainers: Array.isArray(data.maintainers) ? data.maintainers : ['PyCentric'],
      versions,
      latestVersion: versions[0]?.version ?? version,
      modulesTracked: data.modulesTracked ?? docFiles.length,
      lastSyncedAt: `${toIsoDate(data.lastSyncedAt, releasedAt)} 00:00 UTC`,
    };
    latestDate =
      [latestDate, toIsoDate(versions[0]?.releasedAt, releasedAt)].sort().at(-1) ?? latestDate;

    const projectDocEntries: { doc: DocPage; order: number }[] = [];
    for (const file of docFiles) {
      const parsed = readFrontmatter<DocFrontmatter>(file);
      const docData = parsed.data;
      const slug = slugify(docData.id ?? path.basename(file, '.md'));
      const docId = `${projectId}-${slug}`;
      const docVersion = docData.version ?? project.latestVersion;
      const parsedSections = parseMarkdownSections(parsed.content);
      const title =
        docData.title ??
        parsed.content.match(/^#\s+(.+)$/m)?.[1]?.trim() ??
        path.basename(file, '.md');
      const summary = docData.summary ?? firstParagraph(parsed.content).slice(0, 260);
      const wordCount = countWords(parsed.content);
      const updatedAt = toIsoDate(
        docData.updated,
        new Date(parsed.mtime).toISOString().slice(0, 10)
      );
      latestDate = [latestDate, updatedAt].sort().at(-1) ?? latestDate;

      const doc: DocPage = {
        id: docId,
        projectId,
        engine: project.engine,
        category: docData.category ?? 'Guide',
        title,
        path: path.relative(root, file),
        readTimeMin: Math.max(1, Math.round(wordCount / 200)),
        symbols: Array.isArray(docData.symbols) ? docData.symbols : [],
        tags: Array.isArray(docData.tags) ? docData.tags : [],
        outboundRefs: [],
        sensitivity: docData.sensitivity === 'public' ? 'public' : 'internal',
        snapshots: {
          [docVersion]: {
            version: docVersion,
            updatedAt,
            commitSha: docData.commit ?? process.env.GIT_COMMIT?.slice(0, 7) ?? 'local',
            summary,
            versionNotice:
              docData.sensitivity === 'internal'
                ? 'Internal document. Do not redistribute outside PyCentric without approval.'
                : undefined,
            sections: parsedSections.sections,
            rawSource: parsed.content.trim(),
            rawFormat: 'md',
          },
        },
      };

      projectDocEntries.push({
        doc,
        order: typeof docData.order === 'number' ? docData.order : 50,
      });
      for (const [index, block] of parsedSections.mermaidBlocks.entries()) {
        diagrams.push({
          id: `${docId}-diagram-${index + 1}`,
          title:
            docData.diagramTitle ??
            `${title}${parsedSections.mermaidBlocks.length > 1 ? ` diagram ${index + 1}` : ''}`,
          projectId,
          kind: docData.diagramKind ?? 'architecture',
          version: docVersion,
          description: summary,
          updatedAt,
          mermaidCode: block.code,
          linkedDocIds: [docId],
          tags: doc.tags,
        });
      }
    }

    projectDocEntries.sort(
      (a, b) => a.order - b.order || a.doc.title.localeCompare(b.doc.title)
    );
    docs.push(...projectDocEntries.map((entry) => entry.doc));
    projects.push(project);
  }

  projects.sort((a, b) => a.name.localeCompare(b.name));

  // Load external documentation (async, but we run it synchronously via top-level await in ingest script)
  // For now, skip external content in sync loadContent; use loadContentWithExternal instead
  return {
    projects,
    docs,
    diagrams: diagrams.sort((a, b) => a.title.localeCompare(b.title)),
    generatedAt: `${latestDate}T00:00:00.000Z`,
  };
}

export async function loadContentWithExternal(root = CONTENT_DIR): Promise<ContentBundle> {
  const baseBundle = loadContent(root);
  const external = await loadExternalContent(root);
  const allProjects = [...baseBundle.projects, ...external.projects];
  const allDocs = [...baseBundle.docs, ...external.docs];
  const allDiagrams = [...baseBundle.diagrams, ...external.diagrams];
  const finalDate = [baseBundle.generatedAt.slice(0, 10), external.latestDate].sort().at(-1) ?? '1970-01-01';

  allProjects.sort((a, b) => a.name.localeCompare(b.name));
  return {
    projects: allProjects,
    docs: allDocs,
    diagrams: allDiagrams.sort((a, b) => a.title.localeCompare(b.title)),
    generatedAt: `${finalDate}T00:00:00.000Z`,
  };
}

export function renderGeneratedModule(bundle: ContentBundle): string {
  return `/* Generated by scripts/ingest-content.ts. Do not edit by hand. */
import type { DiagramItem, DocPage, ProjectRepo } from '../types/docs';

export const GENERATED_AT = ${JSON.stringify(bundle.generatedAt)};
export const GENERATED_PROJECTS: ProjectRepo[] = ${JSON.stringify(bundle.projects, null, 2)};

export const GENERATED_DOC_PAGES: DocPage[] = ${JSON.stringify(bundle.docs, null, 2)};

export const GENERATED_DIAGRAMS: DiagramItem[] = ${JSON.stringify(bundle.diagrams, null, 2)};
`;
}