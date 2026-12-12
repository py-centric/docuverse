import type {
  ApiEndpoint,
  CrossRefTarget,
  DependencyEdge,
  DependencyNode,
  DeploymentRecord,
  DocEngine,
  DocPage,
  ProjectRepo,
  ReadingTimeEstimate,
  RecentlyViewedItem,
  TocHeadingItem,
  VersionedDocSnapshot,
} from '../types/docs';

export interface BacklinkItem {
  sourceDocId: string;
  sourceTitle: string;
  sourceProjectId: string;
  sourceEngine: DocEngine;
  syntax: string;
}

export function buildBacklinksMap(docPages: DocPage[]): Record<string, BacklinkItem[]> {
  const map: Record<string, BacklinkItem[]> = {};
  for (const page of docPages) {
    for (const ref of page.outboundRefs) {
      if (!map[ref.targetDocId]) {
        map[ref.targetDocId] = [];
      }
      const alreadyExists = map[ref.targetDocId].some(
        (item) => item.sourceDocId === page.id && item.syntax === ref.syntax
      );
      if (!alreadyExists) {
        map[ref.targetDocId].push({
          sourceDocId: page.id,
          sourceTitle: page.title,
          sourceProjectId: page.projectId,
          sourceEngine: page.engine,
          syntax: ref.syntax,
        });
      }
    }
  }
  return map;
}

export function resolveCrossReference(
  refId: string,
  docPages: DocPage[]
): { ref: CrossRefTarget; targetPage: DocPage } | null {
  for (const page of docPages) {
    const found = page.outboundRefs.find((r) => r.refId === refId || r.label === refId);
    if (found) {
      const targetPage = docPages.find((p) => p.id === found.targetDocId);
      if (targetPage) {
        return { ref: found, targetPage };
      }
    }
  }
  return null;
}

export interface DependencyAnalysis {
  nodeId: string;
  directDependencies: DependencyNode[];
  directDependents: DependencyNode[];
  transitiveImpact: DependencyNode[];
  hasCycle: boolean;
}

export function analyzeDependencyNode(
  nodeId: string,
  nodes: DependencyNode[],
  edges: DependencyEdge[]
): DependencyAnalysis {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const directDepIds = edges.filter((e) => e.from === nodeId).map((e) => e.to);
  const directDependentIds = edges.filter((e) => e.to === nodeId).map((e) => e.from);

  // BFS upstream (reverse edges) for transitive impact radius
  const visitedImpact = new Set<string>();
  const queue = [...directDependentIds];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === nodeId || visitedImpact.has(curr)) continue;
    visitedImpact.add(curr);
    for (const edge of edges) {
      if (edge.to === curr && !visitedImpact.has(edge.from) && edge.from !== nodeId) {
        queue.push(edge.from);
      }
    }
  }

  // Cycle detection via 3-color DFS on whole graph
  const color = new Map<string, 'white' | 'gray' | 'black'>();
  for (const n of nodes) color.set(n.id, 'white');

  let hasCycle = false;
  const dfs = (u: string) => {
    color.set(u, 'gray');
    for (const edge of edges) {
      if (edge.from !== u) continue;
      const c = color.get(edge.to);
      if (c === 'gray') {
        hasCycle = true;
      } else if (c === 'white') {
        dfs(edge.to);
      }
    }
    color.set(u, 'black');
  };

  for (const n of nodes) {
    if (color.get(n.id) === 'white') {
      dfs(n.id);
    }
  }

  return {
    nodeId,
    directDependencies: directDepIds
      .map((id) => nodeMap.get(id))
      .filter((n): n is DependencyNode => Boolean(n)),
    directDependents: directDependentIds
      .map((id) => nodeMap.get(id))
      .filter((n): n is DependencyNode => Boolean(n)),
    transitiveImpact: Array.from(visitedImpact)
      .map((id) => nodeMap.get(id))
      .filter((n): n is DependencyNode => Boolean(n)),
    hasCycle,
  };
}

export function exportDocToMarkdown(
  page: DocPage,
  project: ProjectRepo,
  version: string
): string {
  const snapshot = page.snapshots[version] ?? Object.values(page.snapshots)[0];
  if (!snapshot) return `# ${page.title}\n`;

  const lines: string[] = [
    '---',
    `title: "${page.title}"`,
    `project: "${project.name}"`,
    `engine: "${page.engine}"`,
    `version: "${snapshot.version}"`,
    `commit: "${snapshot.commitSha}"`,
    `updated_at: "${snapshot.updatedAt}"`,
    `path: "${page.path}"`,
    '---',
    '',
    `# ${page.title}`,
    '',
    snapshot.summary,
    '',
  ];

  for (const section of snapshot.sections) {
    lines.push(`## ${section.heading}`, '', section.body, '');

    if (section.subsections?.length) {
      for (const sub of section.subsections) {
        lines.push(`### ${sub.heading}`, '', sub.body, '');
      }
    }

    if (section.admonition) {
      lines.push(
        `> **${section.admonition.kind.toUpperCase()} -- ${section.admonition.title}:** ${section.admonition.body}`,
        ''
      );
    }

    if (section.cargoSymbols?.length) {
      for (const sym of section.cargoSymbols) {
        lines.push('```rust', sym.signature, '```', '', sym.description, '');
        if (sym.methods?.length) {
          for (const m of sym.methods) {
            lines.push(`- \`${m.signature}\`: ${m.summary}`);
          }
          lines.push('');
        }
      }
    }

    if (section.sphinxMembers?.length) {
      for (const mem of section.sphinxMembers) {
        lines.push(`### \`${mem.qualifiedName}${mem.signature}\``, '', mem.summary, '');
        if (mem.params.length) {
          lines.push('**Parameters:**');
          for (const p of mem.params) {
            lines.push(`- \`${p.name}\` (*${p.type}*): ${p.description}`);
          }
          lines.push('');
        }
        if (mem.returns) {
          lines.push(`**Returns:** (*${mem.returns.type}*) ${mem.returns.description}`, '');
        }
      }
    }

    if (section.codeTabs?.length) {
      for (const tab of section.codeTabs) {
        lines.push(`**${tab.label}**`, '', `\`\`\`${tab.language}`, tab.code, '```', '');
      }
    }

    if (section.mermaidCode) {
      lines.push(
        `### ${section.mermaidTitle ?? 'Diagram'}`,
        '',
        '```mermaid',
        section.mermaidCode,
        '```',
        ''
      );
    }
  }

  if (page.outboundRefs.length > 0) {
    lines.push('## Cross-References', '');
    for (const ref of page.outboundRefs) {
      lines.push(
        `- \`${ref.syntax}\` -> **${ref.label}** (${ref.targetEngine} · ${ref.targetVersion}): ${ref.summary}`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function exportBundleToMarkdown(
  selectedProjects: ProjectRepo[],
  docPages: DocPage[],
  versionOverrides: Record<string, string>
): string {
  const header = [
    '# DocAtlas Offline Documentation Bundle',
    '',
    `Exported: ${new Date().toISOString().slice(0, 10)}`,
    `Included Repositories: ${selectedProjects.map((p) => `${p.name} (${versionOverrides[p.id] ?? p.latestVersion})`).join(', ')}`,
    '',
    '---',
    '',
  ];

  const sections: string[] = [...header];

  for (const project of selectedProjects) {
    const version = versionOverrides[project.id] ?? project.latestVersion;
    const pages = docPages.filter((d) => d.projectId === project.id);
    sections.push(`# Repository: ${project.name} (${version})`, '', project.description, '');
    for (const page of pages) {
      sections.push(exportDocToMarkdown(page, project, version), '', '---', '');
    }
  }

  return sections.join('\n');
}

export interface AutoGenResult {
  endpoints: ApiEndpoint[];
  warnings: string[];
}

export function autoGenerateApiEndpoints(
  rawSpec: string,
  format: 'openapi-json' | 'sphinx-http' | 'rustdoc-routes',
  projectId: string,
  version: string
): AutoGenResult {
  const trimmed = rawSpec.trim();
  if (!trimmed) {
    return { endpoints: [], warnings: ['Source definition is empty. Provide a spec or route block.'] };
  }

  const endpoints: ApiEndpoint[] = [];
  const warnings: string[] = [];

  if (format === 'openapi-json') {
    try {
      const parsed = JSON.parse(trimmed) as {
        paths?: Record<
          string,
          Record<
            string,
            {
              summary?: string;
              description?: string;
              parameters?: { name: string; in?: string; required?: boolean; description?: string }[];
            }
          >
        >;
      };

      if (!parsed.paths || typeof parsed.paths !== 'object') {
        return { endpoints: [], warnings: ['OpenAPI JSON is missing a top-level "paths" object.'] };
      }

      for (const [path, methodsObj] of Object.entries(parsed.paths)) {
        for (const [methodRaw, op] of Object.entries(methodsObj)) {
          const method = methodRaw.toUpperCase() as ApiEndpoint['method'];
          if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) continue;
          endpoints.push({
            id: `gen-${projectId}-${method.toLowerCase()}-${path.replace(/[^a-z0-9]/gi, '-')}`,
            projectId,
            version,
            method,
            path,
            summary: op.summary ?? `${method} ${path}`,
            description: op.description ?? 'Auto-generated from OpenAPI 3.1 schema definition.',
            sourceEngine: 'openapi',
            sourceOrigin: `openapi.json (${version})`,
            auth: 'Bearer JWT',
            params: (op.parameters ?? []).map((p) => ({
              name: p.name,
              in: (p.in as 'path' | 'query' | 'header' | 'body') ?? 'query',
              type: 'string',
              required: Boolean(p.required),
              description: p.description ?? 'Schema parameter',
              example: 'sample-value',
            })),
            responseStatus: method === 'POST' ? 201 : 200,
            responseExample: JSON.stringify(
              { status: 'ok', generatedFrom: 'openapi-json', path, version },
              null,
              2
            ),
          });
        }
      }
      if (endpoints.length === 0) {
        warnings.push('No valid HTTP operations found in OpenAPI paths.');
      }
    } catch {
      warnings.push('Invalid JSON syntax in OpenAPI specification.');
    }
    return { endpoints, warnings };
  }

  if (format === 'sphinx-http') {
    // Parse Sphinx .. http:get:: /v1/... directives
    const directiveRegex = /\.\.\s+http:(get|post|put|patch|delete)::\s+([^\n]+)\n([\s\S]*?)(?=\n\.\.\s+http:|$)/gi;
    let match: RegExpExecArray | null;
    while ((match = directiveRegex.exec(trimmed)) !== null) {
      const method = match[1].toUpperCase() as ApiEndpoint['method'];
      const path = match[2].trim();
      const block = match[3];
      const summaryLine =
        block
          .split('\n')
          .map((l) => l.trim())
          .find((l) => l.length > 0 && !l.startsWith(':')) ?? `${method} ${path}`;

      const params: ApiEndpoint['params'] = [];
      const paramRegex = /:query\s+([\w_]+):\s*(.+)/gi;
      let pMatch: RegExpExecArray | null;
      while ((pMatch = paramRegex.exec(block)) !== null) {
        params.push({
          name: pMatch[1],
          in: 'query',
          type: 'string',
          required: false,
          description: pMatch[2].trim(),
          example: 'default',
        });
      }

      endpoints.push({
        id: `gen-sphinx-${method.toLowerCase()}-${path.replace(/[^a-z0-9]/gi, '-')}`,
        projectId,
        version,
        method,
        path,
        summary: summaryLine,
        description: `Auto-generated via Sphinx httpdomain directive from ${projectId}.`,
        sourceEngine: 'sphinx',
        sourceOrigin: 'docs/api.rst (sphinxcontrib.httpdomain)',
        auth: 'API Key / Bearer',
        params,
        responseStatus: 200,
        responseExample: JSON.stringify(
          { status: 'ok', source: 'sphinx-autodoc', endpoint: path, version },
          null,
          2
        ),
      });
    }
    if (endpoints.length === 0) {
      warnings.push('No Sphinx `.. http:<method>:: /path` directives matched.');
    }
    return { endpoints, warnings };
  }

  // rustdoc-routes: parse #[route(METHOD, "/path")] /// summary
  const rustRegex =
    /#\[route\(\s*(GET|POST|PUT|PATCH|DELETE)\s*,\s*"([^"]+)"\s*\)\]\s*(?:\/\/\/\s*([^\n]+))?/gi;
  let rMatch: RegExpExecArray | null;
  while ((rMatch = rustRegex.exec(trimmed)) !== null) {
    const method = rMatch[1].toUpperCase() as ApiEndpoint['method'];
    const path = rMatch[2].trim();
    const summary = (rMatch[3] ?? `${method} ${path}`).trim();

    endpoints.push({
      id: `gen-cargo-${method.toLowerCase()}-${path.replace(/[^a-z0-9]/gi, '-')}`,
      projectId,
      version,
      method,
      path,
      summary,
      description: `Auto-generated from Cargo rustdoc #[route] macro attributes.`,
      sourceEngine: 'cargo',
      sourceOrigin: 'src/routes.rs (cargo doc --output-format json)',
      auth: 'mTLS / Internal Token',
      params: [],
      responseStatus: 200,
      responseExample: JSON.stringify(
        { status: 'ok', source: 'rustdoc-json', route: path, version },
        null,
        2
      ),
    });
  }
  if (endpoints.length === 0) {
    warnings.push('No Rustdoc `#[route(METHOD, "/path")]` attributes matched.');
  }
  return { endpoints, warnings };
}

export function triggerDeploymentPipeline(
  existing: DeploymentRecord[],
  input: {
    projectId: string;
    version: string;
    engine: DocEngine;
    simulateFailure: boolean;
    triggeredBy: string;
  }
): DeploymentRecord[] {
  const newId = `dep-${Date.now().toString(36)}`;
  const commitSha = Math.random().toString(16).slice(2, 9);
  const now = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';

  const newRecord: DeploymentRecord = input.simulateFailure
    ? {
        id: newId,
        projectId: input.projectId,
        version: input.version,
        commitSha,
        engine: input.engine,
        environment: 'production',
        status: 'failed',
        triggeredBy: input.triggeredBy,
        startedAt: now,
        durationSec: 47,
        indexedDocs: 0,
        brokenRefs: 3,
        failureReason:
          'Cross-reference verification gate failed: 3 unresolved intersphinx / crate links detected. Production pointer retained on previous healthy release.',
        stages: [
          { name: 'Checkout & Version Matrix', status: 'passed', durationSec: 4, detail: `Checked out ${input.version}` },
          { name: `Engine Build (${input.engine})`, status: 'passed', durationSec: 21, detail: 'Compiled artifacts cleanly' },
          { name: 'Cross-Ref Verification', status: 'failed', durationSec: 14, detail: '3 unresolved symbol references' },
          { name: 'Search Index Build', status: 'skipped', durationSec: 0, detail: 'Skipped after gate failure' },
          { name: 'Atomic Publish & Health Check', status: 'skipped', durationSec: 0, detail: 'Aborted -- rollback ready' },
        ],
      }
    : {
        id: newId,
        projectId: input.projectId,
        version: input.version,
        commitSha,
        engine: input.engine,
        environment: 'production',
        status: 'active',
        triggeredBy: input.triggeredBy,
        startedAt: now,
        durationSec: 52,
        indexedDocs: 48,
        brokenRefs: 0,
        stages: [
          { name: 'Checkout & Version Matrix', status: 'passed', durationSec: 4, detail: `Checked out ${input.version}` },
          { name: `Engine Build (${input.engine})`, status: 'passed', durationSec: 19, detail: 'Compiled static bundle' },
          { name: 'Cross-Ref Verification', status: 'passed', durationSec: 9, detail: '0 broken references' },
          { name: 'Search Index Build', status: 'passed', durationSec: 11, detail: 'Indexed 48 modules across versions' },
          { name: 'Atomic Publish & Health Check', status: 'passed', durationSec: 9, detail: 'HTTP 200 verified across 4 edge PoPs' },
        ],
      };

  const updated = existing.map((item) => {
    if (!input.simulateFailure && item.projectId === input.projectId && item.status === 'active') {
      return { ...item, status: 'healthy' as const };
    }
    return item;
  });

  return [newRecord, ...updated];
}

export function rollbackDeployment(
  existing: DeploymentRecord[],
  projectId: string,
  targetHealthyId?: string
): { deployments: DeploymentRecord[]; rolledBackTo: DeploymentRecord | null } {
  const candidates = existing.filter(
    (d) =>
      d.projectId === projectId &&
      (targetHealthyId
        ? d.id === targetHealthyId && d.status !== 'failed'
        : d.status === 'healthy')
  );
  const target = candidates[0];
  if (!target) {
    return { deployments: existing, rolledBackTo: null };
  }

  const now = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  const auditEntry: DeploymentRecord = {
    id: `dep-rb-${Date.now().toString(36)}`,
    projectId: target.projectId,
    version: target.version,
    commitSha: target.commitSha,
    engine: target.engine,
    environment: 'production',
    status: 'active',
    triggeredBy: 'Instant Rollback Policy',
    startedAt: now,
    durationSec: 3,
    indexedDocs: target.indexedDocs,
    brokenRefs: 0,
    rollbackFromId: target.id,
    stages: [
      { name: 'Immutable Artifact Lookup', status: 'passed', durationSec: 1, detail: `Located verified snapshot ${target.id}` },
      { name: 'Search Index Pointer Swap', status: 'passed', durationSec: 1, detail: `Restored index for ${target.version}` },
      { name: 'Atomic Edge Symlink Swap', status: 'passed', durationSec: 1, detail: 'Zero-downtime traffic shift complete' },
    ],
  };

  const updated = existing.map((item) => {
    if (item.projectId !== projectId) return item;
    if (item.status === 'active') {
      return { ...item, status: 'rolled-back' as const };
    }
    return item;
  });

  return {
    deployments: [auditEntry, ...updated],
    rolledBackTo: target,
  };
}

export function computeReadingProgress(
  scrollY: number,
  articleTop: number,
  articleHeight: number,
  viewportHeight: number
): number {
  if (!Number.isFinite(articleHeight) || articleHeight <= 0) return 0;
  const scrollableDistance = articleHeight - viewportHeight * 0.75;
  if (scrollableDistance <= 12) return 100;
  const scrolledIntoArticle = scrollY - articleTop;
  const ratio = scrolledIntoArticle / scrollableDistance;
  return Math.max(0, Math.min(100, Math.round(ratio * 100)));
}

export interface FeedbackValidationResult {
  valid: boolean;
  errors: {
    title?: string;
    details?: string;
  };
}

export function validateFeedbackSubmission(input: {
  title: string;
  details: string;
}): FeedbackValidationResult {
  const errors: { title?: string; details?: string } = {};
  const title = input.title.trim();
  const details = input.details.trim();

  if (title.length < 4) {
    errors.title = 'Enter a brief summary (at least 4 characters).';
  }
  if (details.length < 10) {
    errors.details = 'Describe the suggested edit or issue (at least 10 characters).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function matchDiagramNodeToDoc(
  nodeLabel: string,
  docPages: DocPage[]
): DocPage | null {
  const normalized = nodeLabel.toLowerCase().trim();
  if (!normalized) return null;

  const keywordMap: { pattern: RegExp; docId: string }[] = [
    { pattern: /pypulse|telemetry|sdk/, docId: 'pypulse-telemetry-client' },
    { pattern: /nexus|gateway|edge|ingest/, docId: 'nexus-edge-contract' },
    { pattern: /ring\s*buffer|helios\s*runtime|rt\b/, docId: 'helios-ringbuffer' },
    { pattern: /wal|segment\s*writer/, docId: 'helios-wal-storage' },
    { pattern: /pipeline|canary|rollback|builder|index|validator|symlink/, docId: 'aether-pipelines' },
    { pattern: /aether|control\s*plane|routing|mesh|cp\b/, docId: 'aether-mesh-routing' },
  ];

  for (const entry of keywordMap) {
    if (entry.pattern.test(normalized)) {
      const found = docPages.find((d) => d.id === entry.docId);
      if (found) return found;
    }
  }

  return (
    docPages.find(
      (d) =>
        normalized.includes(d.title.toLowerCase()) ||
        d.symbols.some((s) => normalized.includes(s.toLowerCase()))
    ) ?? null
  );
}

export function slugifyHeading(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || 'section';
}

export function countWords(text: string): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function calculateReadingTime(
  snapshot: VersionedDocSnapshot,
  wpm = 200
): ReadingTimeEstimate {
  const safeWpm = wpm > 0 ? wpm : 200;
  const chunks: string[] = [snapshot.summary];

  for (const section of snapshot.sections) {
    chunks.push(section.heading, section.body);

    if (section.subsections?.length) {
      for (const sub of section.subsections) {
        chunks.push(sub.heading, sub.body);
      }
    }

    if (section.admonition) {
      chunks.push(section.admonition.title, section.admonition.body);
    }

    if (section.cargoSymbols?.length) {
      for (const sym of section.cargoSymbols) {
        chunks.push(sym.description);
        for (const m of sym.methods ?? []) {
          chunks.push(m.summary);
        }
      }
    }

    if (section.sphinxMembers?.length) {
      for (const member of section.sphinxMembers) {
        chunks.push(member.summary);
        for (const p of member.params) {
          chunks.push(p.description);
        }
        if (member.returns) {
          chunks.push(member.returns.description);
        }
        for (const r of member.raises ?? []) {
          chunks.push(r.description);
        }
      }
    }
  }

  const wordCount = countWords(chunks.join(' '));
  const minutes = Math.max(1, Math.ceil(wordCount / safeWpm));

  return {
    minutes,
    wordCount,
    wpm: safeWpm,
    label: `${minutes} min read`,
  };
}

export interface SnapshotContentSummary {
  sectionCount: number;
  codeBlockCount: number;
  diagramCount: number;
}

export type DocLengthTier = 'Quick read' | 'Standard guide' | 'Deep dive';

export function summarizeSnapshotContent(
  snapshot: VersionedDocSnapshot
): SnapshotContentSummary {
  let codeBlockCount = 0;
  let diagramCount = 0;

  for (const section of snapshot.sections) {
    if (section.codeTabs?.length) {
      codeBlockCount += section.codeTabs.length;
    }
    if (section.cargoSymbols?.length) {
      codeBlockCount += section.cargoSymbols.filter((s) => Boolean(s.sourceSnippet)).length;
    }
    if (section.mermaidCode) {
      diagramCount += 1;
    }
  }

  return {
    sectionCount: snapshot.sections.length,
    codeBlockCount,
    diagramCount,
  };
}

export function classifyDocumentLength(
  wordCount: number,
  summary?: SnapshotContentSummary
): DocLengthTier {
  const weightedScore =
    wordCount + (summary?.codeBlockCount ?? 0) * 45 + (summary?.diagramCount ?? 0) * 60;
  if (weightedScore < 260) return 'Quick read';
  if (weightedScore <= 620) return 'Standard guide';
  return 'Deep dive';
}

export function computeRemainingReadingTime(
  totalMinutes: number,
  progressPercent: number
): string {
  const safeMinutes = Math.max(1, totalMinutes);
  const clamped = Math.min(100, Math.max(0, progressPercent));
  if (clamped <= 0) return `${safeMinutes} min total`;
  if (clamped >= 98) return 'Finished';
  const remaining = Math.max(1, Math.ceil(safeMinutes * ((100 - clamped) / 100)));
  return `~${remaining} min left`;
}

export interface HeadingLikeElement {
  tagName: string;
  id?: string;
  textContent: string | null;
}

export function extractTocHeadingsFromElements(
  elements: Iterable<HeadingLikeElement>
): TocHeadingItem[] {
  const items: TocHeadingItem[] = [];
  const usedIds = new Set<string>();

  for (const el of elements) {
    const tag = el.tagName.toUpperCase();
    if (tag !== 'H2' && tag !== 'H3') continue;
    const text = (el.textContent ?? '').trim();
    if (!text) continue;

    const baseId = (el.id ?? '').trim() || slugifyHeading(text);
    let uniqueId = baseId;
    let suffix = 2;
    while (usedIds.has(uniqueId)) {
      uniqueId = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(uniqueId);

    items.push({
      id: uniqueId,
      text,
      level: tag === 'H2' ? 2 : 3,
    });
  }

  return items;
}

export function extractTocHeadingsFromSnapshot(
  snapshot: VersionedDocSnapshot
): TocHeadingItem[] {
  const items: TocHeadingItem[] = [];
  for (const section of snapshot.sections) {
    items.push({
      id: section.id,
      text: section.heading,
      level: 2,
    });
    for (const sub of section.subsections ?? []) {
      items.push({
        id: sub.id,
        text: sub.heading,
        level: 3,
      });
    }
  }
  return items;
}

export function recordRecentlyViewed(
  existing: RecentlyViewedItem[],
  entry: RecentlyViewedItem,
  limit = 5
): RecentlyViewedItem[] {
  const safeLimit = limit > 0 ? limit : 5;
  const filtered = existing.filter((item) => item.docId !== entry.docId);
  return [entry, ...filtered].slice(0, safeLimit);
}

export interface DocSpeechSegment {
  id: string;
  label: string;
  text: string;
}

export interface DocSpeechScript {
  fullText: string;
  segments: DocSpeechSegment[];
  totalWords: number;
}

export function buildDocSpeechScript(
  docTitle: string,
  projectName: string,
  snapshot: VersionedDocSnapshot
): DocSpeechScript {
  const segments: DocSpeechSegment[] = [];

  const introText = `${docTitle}. ${projectName}, version ${snapshot.version}. ${snapshot.summary}`.trim();
  segments.push({
    id: 'intro',
    label: docTitle,
    text: introText,
  });

  for (const section of snapshot.sections) {
    const parts: string[] = [`${section.heading}.`, section.body];

    if (section.subsections?.length) {
      for (const sub of section.subsections) {
        parts.push(`${sub.heading}. ${sub.body}`);
      }
    }

    if (section.admonition) {
      parts.push(
        `${section.admonition.kind} note: ${section.admonition.title}. ${section.admonition.body}`
      );
    }

    if (section.cargoSymbols?.length) {
      for (const sym of section.cargoSymbols) {
        parts.push(`Rust ${sym.kind}: ${sym.description}`);
      }
    }

    if (section.sphinxMembers?.length) {
      for (const member of section.sphinxMembers) {
        parts.push(`Python ${member.directive} ${member.qualifiedName}: ${member.summary}`);
      }
    }

    const cleanSectionText = parts
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleanSectionText) {
      segments.push({
        id: section.id,
        label: section.heading,
        text: cleanSectionText,
      });
    }
  }

  const fullText = segments.map((s) => s.text).join(' ');
  return {
    fullText,
    segments,
    totalWords: countWords(fullText),
  };
}

export interface RepoStarMetric {
  projectId: string;
  slug: string;
  stars: number;
  formatted: string;
  deltaToday: number;
  source: 'live-api' | 'telemetry-feed';
  fetchedAt: string;
}

const KNOWN_REPO_BASE_STARS: Record<string, { stars: number; deltaToday: number }> = {
  'aether-core': { stars: 4820, deltaToday: 18 },
  'helios-runtime': { stars: 7340, deltaToday: 29 },
  'pypulse-sdk': { stars: 3190, deltaToday: 14 },
  'nexus-gateway': { stars: 2650, deltaToday: 11 },
};

export function formatStarCount(stars: number): string {
  const safe = Math.max(0, Math.round(stars));
  if (safe < 1000) {
    return String(safe);
  }
  const k = safe / 1000;
  return `${k.toFixed(1).replace(/\.0$/, '')}k`;
}

export function computeBaselineRepoStars(project: ProjectRepo): {
  stars: number;
  deltaToday: number;
} {
  const known = KNOWN_REPO_BASE_STARS[project.id];
  if (known) {
    return { ...known };
  }
  const avgCoverage =
    project.versions.reduce((acc, v) => acc + v.docCoverage, 0) /
    Math.max(1, project.versions.length);
  const stars = Math.round(project.modulesTracked * 145 + avgCoverage * 12);
  const deltaToday = Math.max(3, Math.round(project.modulesTracked * 0.7));
  return { stars, deltaToday };
}

export function getInitialRepositoryStars(
  projects: ProjectRepo[]
): Record<string, RepoStarMetric> {
  const nowIso = new Date().toISOString();
  const map: Record<string, RepoStarMetric> = {};
  for (const proj of projects) {
    const { stars, deltaToday } = computeBaselineRepoStars(proj);
    map[proj.id] = {
      projectId: proj.id,
      slug: proj.slug,
      stars,
      formatted: formatStarCount(stars),
      deltaToday,
      source: 'telemetry-feed',
      fetchedAt: nowIso,
    };
  }
  return map;
}

export async function fetchLiveRepositoryStars(
  projects: ProjectRepo[],
  customFetcher?: (
    slug: string,
    repositoryUrl: string
  ) => Promise<{ stargazers_count?: number; stars?: number; deltaToday?: number } | null>,
  livePulseOffset = 0
): Promise<Record<string, RepoStarMetric>> {
  const nowIso = new Date().toISOString();
  const entries = await Promise.all(
    projects.map(async (proj) => {
      const baseline = computeBaselineRepoStars(proj);
      let stars = baseline.stars + livePulseOffset;
      let deltaToday = baseline.deltaToday + Math.max(0, livePulseOffset);
      let source: RepoStarMetric['source'] = 'telemetry-feed';

      if (customFetcher) {
        try {
          const payload = await customFetcher(proj.slug, proj.repositoryUrl);
          const remoteStars = payload?.stargazers_count ?? payload?.stars;
          if (typeof remoteStars === 'number' && Number.isFinite(remoteStars) && remoteStars >= 0) {
            stars = Math.round(remoteStars);
            source = 'live-api';
          }
          if (typeof payload?.deltaToday === 'number' && Number.isFinite(payload.deltaToday)) {
            deltaToday = Math.max(0, Math.round(payload.deltaToday));
          }
        } catch {
          // Gracefully fall back to telemetry feed baseline if remote endpoint fails
        }
      }

      const metric: RepoStarMetric = {
        projectId: proj.id,
        slug: proj.slug,
        stars,
        formatted: formatStarCount(stars),
        deltaToday,
        source,
        fetchedAt: nowIso,
      };
      return [proj.id, metric] as const;
    })
  );

  return Object.fromEntries(entries);
}

export interface MermaidThumbnailNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface MermaidThumbnailEdge {
  from: string;
  to: string;
  dashed: boolean;
}

export interface MermaidThumbnailPreview {
  diagramType: 'sequence' | 'flowchart';
  direction: 'LR' | 'TD';
  nodes: MermaidThumbnailNode[];
  edges: MermaidThumbnailEdge[];
}

/**
 * Pure parser that extracts a compact node-and-edge layout from Mermaid diagram syntax
 * (`sequenceDiagram`, `flowchart LR`, `flowchart TD`, `graph LR`, etc.) for thumbnail rendering.
 */
export function parseMermaidThumbnailPreview(code: string): MermaidThumbnailPreview {
  const lines = code
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('%%'));

  const header = (lines[0] ?? '').toLowerCase();
  const isSequence = header.startsWith('sequencediagram');
  const isTopDown = /\b(td|tb)\b/i.test(lines[0] ?? '');
  const direction: 'LR' | 'TD' = isTopDown ? 'TD' : 'LR';

  const nodeMap = new Map<string, string>();
  const rawEdges: { from: string; to: string; dashed: boolean }[] = [];

  const registerNode = (rawToken: string): string => {
    const cleaned = rawToken.trim();
    const bracketMatch = cleaned.match(/^([A-Za-z0-9_.-]+)\s*(?:\[([^\]]+)\]|"([^"]+)"|\(([^)]+)\))?/);
    const id = (bracketMatch?.[1] ?? cleaned).replace(/[^A-Za-z0-9_.-]/g, '');
    if (!id) return 'node';
    const rawLabel =
      bracketMatch?.[2] ?? bracketMatch?.[3] ?? bracketMatch?.[4] ?? nodeMap.get(id) ?? id;
    const shortLabel = rawLabel
      .replace(/\\n/g, ' ')
      .replace(/["[\]()]/g, '')
      .trim()
      .slice(0, 14);
    if (!nodeMap.has(id) || nodeMap.get(id) === id) {
      nodeMap.set(id, shortLabel || id);
    }
    return id;
  };

  for (const line of lines.slice(1)) {
    if (/^(subgraph|end|style|classDef|class|click|note)\b/i.test(line)) {
      continue;
    }

    if (isSequence) {
      const partMatch = line.match(/^(?:participant|actor)\s+([A-Za-z0-9_.-]+)(?:\s+as\s+(.+))?$/i);
      if (partMatch) {
        const id = partMatch[1];
        const label = (partMatch[2] ?? id).replace(/\\n/g, ' ').trim().slice(0, 14);
        nodeMap.set(id, label);
        continue;
      }

      const seqMatch = line.match(/^([A-Za-z0-9_.-]+)\s*(--?>?>|--?[x)])\s*([A-Za-z0-9_.-]+)\s*:/);
      if (seqMatch) {
        const fromId = registerNode(seqMatch[1]);
        const dashed = seqMatch[2].startsWith('--');
        const toId = registerNode(seqMatch[3]);
        rawEdges.push({ from: fromId, to: toId, dashed });
      }
    } else {
      const flowMatch = line.match(
        /^([A-Za-z0-9_.-]+(?:\[[^\]]+\]|\([^)]+\))?)\s*(-->|-\.->|==>|--\s+[^-]+\s+-->|-\.\s+[^.]+\s+\.->)\s*(?:\|[^|]*\|\s*)?([A-Za-z0-9_.-]+(?:\[[^\]]+\]|\([^)]+\))?)/
      );
      if (flowMatch) {
        const fromId = registerNode(flowMatch[1]);
        const dashed = flowMatch[2].includes('.');
        const toId = registerNode(flowMatch[3]);
        rawEdges.push({ from: fromId, to: toId, dashed });
      }
    }
  }

  const entries = Array.from(nodeMap.entries()).slice(0, 4);
  if (entries.length === 0) {
    entries.push(['N1', 'Source'], ['N2', 'Target']);
    rawEdges.push({ from: 'N1', to: 'N2', dashed: false });
  }

  // Position nodes inside a 140x64 thumbnail coordinate box
  const nodes: MermaidThumbnailNode[] = entries.map(([id, label], idx) => {
    const count = entries.length;
    if (isSequence) {
      const spacing = 120 / Math.max(1, count);
      return {
        id,
        label,
        x: Math.round(14 + idx * spacing + spacing / 2),
        y: 16,
      };
    }
    if (direction === 'TD') {
      const xPositions = [38, 102, 38, 102];
      const yPositions = [18, 18, 48, 48];
      return {
        id,
        label,
        x: xPositions[idx % 4],
        y: yPositions[idx % 4],
      };
    }
    const xSpacing = 112 / Math.max(1, count - 1 || 1);
    const yAlter = count <= 2 ? 32 : idx % 2 === 0 ? 20 : 45;
    return {
      id,
      label,
      x: Math.round(16 + idx * xSpacing),
      y: yAlter,
    };
  });

  const validIds = new Set(nodes.map((n) => n.id));
  const edges = rawEdges
    .filter((e) => validIds.has(e.from) && validIds.has(e.to))
    .slice(0, 5);

  return {
    diagramType: isSequence ? 'sequence' : 'flowchart',
    direction,
    nodes,
    edges,
  };
}



