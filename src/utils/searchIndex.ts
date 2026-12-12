import type {
  ApiEndpoint,
  DiagramItem,
  DocEngine,
  DocPage,
  ProjectRepo,
  ReleaseEntry,
  SearchDateRange,
  SearchDocType,
  SearchDocument,
  SearchIndexStats,
  SearchResult,
} from '../types/docs';

export interface InvertedIndex {
  documents: Map<string, SearchDocument>;
  postings: Map<string, Map<string, { tf: number; fieldWeight: number }>>;
  stats: SearchIndexStats;
}

export type SearchSortOrder = 'relevance' | 'newest' | 'oldest';

export interface SearchFilterOptions {
  projectId?: string;
  engine?: DocEngine | 'all';
  kind?: SearchDocument['kind'] | 'all';
  docType?: SearchDocType | 'all';
  dateRange?: SearchDateRange;
  updatedAfter?: string;
  referenceDate?: string;
  version?: string;
  sortBy?: SearchSortOrder;
  limit?: number;
}

export interface SearchFacetCounts {
  byProject: Record<string, number>;
  byDocType: Record<SearchDocType | 'all', number>;
  byDateRange: Record<SearchDateRange, number>;
}

export const PORTAL_REFERENCE_DATE = '2026-12-03';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'are',
  'into',
  'using',
  'your',
  'when',
]);

export function tokenize(input: string): string[] {
  if (!input) return [];
  return input
    .toLowerCase()
    .replace(/[^a-z0-9_:/.-]+/g, ' ')
    .split(/\s+/)
    .flatMap((token) => {
      const cleaned = token.replace(/^[:./-]+|[:./-]+$/g, '');
      if (!cleaned) return [];
      const parts = cleaned.split(/[:/._-]+/).filter((p) => p.length >= 2);
      return parts.length > 1 ? [cleaned, ...parts] : [cleaned];
    })
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

export function collectSearchDocuments(
  projects: ProjectRepo[],
  docPages: DocPage[],
  endpoints: ApiEndpoint[],
  diagrams: DiagramItem[],
  releases: ReleaseEntry[]
): SearchDocument[] {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const docs: SearchDocument[] = [];

  for (const page of docPages) {
    const project = projectMap.get(page.projectId);
    if (!project) continue;
    for (const [version, snap] of Object.entries(page.snapshots)) {
      const sectionText = snap.sections
        .map((s) => {
          const subs = (s.subsections ?? [])
            .map((sub) => `${sub.heading} ${sub.body}`)
            .join(' ');
          const cargo = (s.cargoSymbols ?? [])
            .map((c) => `${c.signature} ${c.description}`)
            .join(' ');
          const sphinx = (s.sphinxMembers ?? [])
            .map((m) => `${m.qualifiedName} ${m.signature} ${m.summary}`)
            .join(' ');
          return `${s.heading} ${s.body} ${subs} ${cargo} ${sphinx}`;
        })
        .join(' ');

      const docType: SearchDocType =
        page.engine === 'zensical' ? 'guide' : 'reference';

      docs.push({
        id: `doc:${page.id}@${version}`,
        kind: 'doc',
        docType,
        projectId: page.projectId,
        projectName: project.name,
        engine: page.engine,
        version,
        updatedAt: snap.updatedAt,
        isLatestVersion: version === project.latestVersion,
        title: page.title,
        subtitle: `${page.category} · ${page.path}`,
        body: `${snap.summary} ${sectionText} ${page.tags.join(' ')}`,
        symbols: [...page.symbols, ...page.outboundRefs.map((r) => r.label)],
        targetView: 'docs',
        targetId: page.id,
      });
    }
  }

  for (const ep of endpoints) {
    const project = projectMap.get(ep.projectId);
    if (!project) continue;
    const verMeta =
      project.versions.find((v) => v.version === ep.version) ??
      project.versions[0];
    docs.push({
      id: `api:${ep.id}`,
      kind: 'api',
      docType: 'api',
      projectId: ep.projectId,
      projectName: project.name,
      engine: ep.sourceEngine,
      version: ep.version,
      updatedAt: verMeta?.releasedAt ?? '2026-11-30',
      isLatestVersion: ep.version === project.latestVersion,
      title: `${ep.method} ${ep.path}`,
      subtitle: ep.summary,
      body: `${ep.description} ${ep.params.map((p) => `${p.name} ${p.description}`).join(' ')}`,
      symbols: [ep.path, ep.method, ep.sourceOrigin],
      targetView: 'api',
      targetId: ep.id,
    });
  }

  for (const diagram of diagrams) {
    const project = projectMap.get(diagram.projectId);
    if (!project) continue;
    docs.push({
      id: `diagram:${diagram.id}`,
      kind: 'diagram',
      docType: 'diagram',
      projectId: diagram.projectId,
      projectName: project.name,
      engine: project.engine,
      version: diagram.version,
      updatedAt: diagram.updatedAt,
      isLatestVersion: diagram.version === project.latestVersion,
      title: diagram.title,
      subtitle: `${diagram.kind} diagram`,
      body: `${diagram.description} ${diagram.mermaidCode}`,
      symbols: [diagram.kind, ...diagram.linkedDocIds],
      targetView: 'diagrams',
      targetId: diagram.id,
    });
  }

  for (const rel of releases) {
    const project = projectMap.get(rel.projectId);
    if (!project) continue;
    docs.push({
      id: `changelog:${rel.id}`,
      kind: 'changelog',
      docType: 'changelog',
      projectId: rel.projectId,
      projectName: project.name,
      engine: project.engine,
      version: rel.version,
      updatedAt: rel.date,
      isLatestVersion: rel.version === project.latestVersion,
      title: `${project.name} ${rel.version} Release Notes`,
      subtitle: `Released ${rel.date}`,
      body: `${rel.summary} ${rel.highlights.map((h) => `${h.type} ${h.text}`).join(' ')} ${rel.migrationNote ?? ''}`,
      symbols: [rel.version, rel.tagSha],
      targetView: 'releases',
      targetId: rel.id,
    });
  }

  return docs;
}

export function buildSearchIndex(searchDocs: SearchDocument[]): InvertedIndex {
  const start = performance.now();
  const documents = new Map<string, SearchDocument>();
  const postings = new Map<string, Map<string, { tf: number; fieldWeight: number }>>();
  const byEngine: Record<DocEngine, number> = {
    zensical: 0,
    sphinx: 0,
    cargo: 0,
    openapi: 0,
  };

  const addTokens = (docId: string, tokens: string[], weight: number) => {
    for (const token of tokens) {
      let docPostings = postings.get(token);
      if (!docPostings) {
        docPostings = new Map();
        postings.set(token, docPostings);
      }
      const existing = docPostings.get(docId);
      if (existing) {
        existing.tf += 1;
        existing.fieldWeight = Math.max(existing.fieldWeight, weight);
      } else {
        docPostings.set(docId, { tf: 1, fieldWeight: weight });
      }
    }
  };

  for (const doc of searchDocs) {
    documents.set(doc.id, doc);
    byEngine[doc.engine] = (byEngine[doc.engine] ?? 0) + 1;

    addTokens(doc.id, tokenize(doc.title), 4.0);
    addTokens(doc.id, tokenize(doc.symbols.join(' ')), 3.5);
    addTokens(doc.id, tokenize(doc.subtitle), 2.0);
    addTokens(doc.id, tokenize(doc.body), 1.0);
  }

  const elapsed = Math.max(1, Math.round((performance.now() - start) * 10) / 10);

  return {
    documents,
    postings,
    stats: {
      totalDocuments: searchDocs.length,
      uniqueTokens: postings.size,
      byEngine,
      lastBuiltAt: new Date().toISOString(),
      buildDurationMs: elapsed,
    },
  };
}

function buildSnippet(body: string, queryTerms: string[]): string {
  const clean = body.replace(/\s+/g, ' ').trim();
  if (clean.length <= 160) return clean;
  const lower = clean.toLowerCase();
  let matchIdx = -1;
  for (const term of queryTerms) {
    const idx = lower.indexOf(term);
    if (idx !== -1 && (matchIdx === -1 || idx < matchIdx)) {
      matchIdx = idx;
    }
  }
  if (matchIdx === -1) {
    return `${clean.slice(0, 156)}...`;
  }
  const start = Math.max(0, matchIdx - 48);
  const end = Math.min(clean.length, start + 156);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < clean.length ? '...' : '';
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

export function matchesLastModifiedFilter(
  updatedAt: string,
  dateRange: SearchDateRange = 'all',
  updatedAfter?: string,
  referenceDate: string = PORTAL_REFERENCE_DATE
): boolean {
  const docTime = Date.parse(`${updatedAt}T00:00:00Z`);
  if (Number.isNaN(docTime)) return true;

  if (updatedAfter && updatedAfter.trim()) {
    const cutoff = Date.parse(`${updatedAfter.trim()}T00:00:00Z`);
    if (!Number.isNaN(cutoff) && docTime < cutoff) {
      return false;
    }
  }

  if (!dateRange || dateRange === 'all') return true;

  const refTime = Date.parse(`${referenceDate}T00:00:00Z`);
  if (Number.isNaN(refTime)) return true;

  const diffDays = (refTime - docTime) / (1000 * 60 * 60 * 24);
  if (dateRange === '7d') return diffDays <= 7;
  if (dateRange === '30d') return diffDays <= 30;
  if (dateRange === '90d') return diffDays <= 90;
  if (dateRange === 'older') return diffDays > 90;
  return true;
}

export function querySearchIndex(
  index: InvertedIndex,
  rawQuery: string,
  filters: SearchFilterOptions = {}
): SearchResult[] {
  const queryTerms = Array.from(new Set(tokenize(rawQuery)));
  const totalDocs = Math.max(1, index.documents.size);
  const limit = filters.limit ?? 24;

  const matchesFilter = (doc: SearchDocument): boolean => {
    if (filters.projectId && filters.projectId !== 'all' && doc.projectId !== filters.projectId) {
      return false;
    }
    if (filters.engine && filters.engine !== 'all' && doc.engine !== filters.engine) {
      return false;
    }
    if (filters.kind && filters.kind !== 'all' && doc.kind !== filters.kind) {
      return false;
    }
    if (filters.docType && filters.docType !== 'all' && doc.docType !== filters.docType) {
      return false;
    }
    if (filters.version && filters.version !== 'all' && doc.version !== filters.version) {
      return false;
    }
    if (
      !matchesLastModifiedFilter(
        doc.updatedAt,
        filters.dateRange ?? 'all',
        filters.updatedAfter,
        filters.referenceDate ?? PORTAL_REFERENCE_DATE
      )
    ) {
      return false;
    }
    return true;
  };

  const sortBy = filters.sortBy ?? 'relevance';

  const compareResults = (a: SearchResult, b: SearchResult): number => {
    if (sortBy === 'newest') {
      return (
        b.doc.updatedAt.localeCompare(a.doc.updatedAt) ||
        b.score - a.score ||
        a.doc.title.localeCompare(b.doc.title)
      );
    }
    if (sortBy === 'oldest') {
      return (
        a.doc.updatedAt.localeCompare(b.doc.updatedAt) ||
        b.score - a.score ||
        a.doc.title.localeCompare(b.doc.title)
      );
    }
    return (
      b.score - a.score ||
      b.doc.updatedAt.localeCompare(a.doc.updatedAt) ||
      a.doc.title.localeCompare(b.doc.title)
    );
  };

  if (queryTerms.length === 0) {
    return Array.from(index.documents.values())
      .filter(matchesFilter)
      .map((doc) => ({
        doc,
        score: 1,
        snippet: buildSnippet(doc.body, []),
        matchedTerms: [],
      }))
      .sort(compareResults)
      .slice(0, limit);
  }

  const scores = new Map<string, { score: number; matched: Set<string> }>();

  for (const term of queryTerms) {
    // Exact token match + prefix match for responsive search-as-you-type
    for (const [indexedToken, docPostings] of index.postings.entries()) {
      const isExact = indexedToken === term;
      const isPrefix = !isExact && term.length >= 2 && indexedToken.startsWith(term);
      if (!isExact && !isPrefix) continue;

      const df = docPostings.size;
      const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5)) + 1;
      const matchMultiplier = isExact ? 1.0 : 0.65;

      for (const [docId, entry] of docPostings.entries()) {
        const doc = index.documents.get(docId);
        if (!doc || !matchesFilter(doc)) continue;

        const tfNorm = (entry.tf * 2.2) / (entry.tf + 1.2);
        const contribution = tfNorm * idf * entry.fieldWeight * matchMultiplier;

        const prev = scores.get(docId);
        if (prev) {
          prev.score += contribution;
          prev.matched.add(term);
        } else {
          scores.set(docId, { score: contribution, matched: new Set([term]) });
        }
      }
    }
  }

  const results: SearchResult[] = [];
  for (const [docId, entry] of scores.entries()) {
    const doc = index.documents.get(docId);
    if (!doc) continue;
    // Boost documents that match more distinct query terms and latest versions
    const coverageBoost = 1 + (entry.matched.size / queryTerms.length) * 0.5;
    const latestBoost = doc.isLatestVersion ? 1.15 : 1.0;
    results.push({
      doc,
      score: Math.round(entry.score * coverageBoost * latestBoost * 100) / 100,
      snippet: buildSnippet(doc.body, Array.from(entry.matched)),
      matchedTerms: Array.from(entry.matched),
    });
  }

  return results.sort(compareResults).slice(0, limit);
}

/**
 * Computes live facet counts by Repository, Document Type (Guide, API, Reference, Diagram, Changelog),
 * and Last-Modified Date range for the current search query and active non-target filters.
 */
export function computeSearchFacetCounts(
  index: InvertedIndex,
  rawQuery: string,
  filters: SearchFilterOptions = {}
): SearchFacetCounts {
  const baseResults = querySearchIndex(index, rawQuery, {
    engine: filters.engine,
    version: filters.version,
    updatedAfter: filters.updatedAfter,
    referenceDate: filters.referenceDate,
    limit: 500,
  });

  const byProject: Record<string, number> = { all: 0 };
  const byDocType: Record<SearchDocType | 'all', number> = {
    all: 0,
    guide: 0,
    api: 0,
    reference: 0,
    diagram: 0,
    changelog: 0,
  };
  const byDateRange: Record<SearchDateRange, number> = {
    all: 0,
    '7d': 0,
    '30d': 0,
    '90d': 0,
    older: 0,
  };

  const refDate = filters.referenceDate ?? PORTAL_REFERENCE_DATE;

  for (const res of baseResults) {
    const { doc } = res;
    const matchesProject =
      !filters.projectId || filters.projectId === 'all' || doc.projectId === filters.projectId;
    const matchesDocType =
      !filters.docType || filters.docType === 'all' || doc.docType === filters.docType;
    const matchesDate = matchesLastModifiedFilter(
      doc.updatedAt,
      filters.dateRange ?? 'all',
      filters.updatedAfter,
      refDate
    );

    if (matchesDocType && matchesDate) {
      byProject.all += 1;
      byProject[doc.projectId] = (byProject[doc.projectId] ?? 0) + 1;
    }

    if (matchesProject && matchesDate) {
      byDocType.all += 1;
      byDocType[doc.docType] = (byDocType[doc.docType] ?? 0) + 1;
    }

    if (matchesProject && matchesDocType) {
      byDateRange.all += 1;
      if (matchesLastModifiedFilter(doc.updatedAt, '7d', filters.updatedAfter, refDate)) {
        byDateRange['7d'] += 1;
      }
      if (matchesLastModifiedFilter(doc.updatedAt, '30d', filters.updatedAfter, refDate)) {
        byDateRange['30d'] += 1;
      }
      if (matchesLastModifiedFilter(doc.updatedAt, '90d', filters.updatedAfter, refDate)) {
        byDateRange['90d'] += 1;
      }
      if (matchesLastModifiedFilter(doc.updatedAt, 'older', filters.updatedAfter, refDate)) {
        byDateRange.older += 1;
      }
    }
  }

  return { byProject, byDocType, byDateRange };
}

export const MAX_SEARCH_HISTORY = 5;

export const DEFAULT_SEARCH_HISTORY: string[] = [
  'RingBuffer',
  'TelemetryClient',
  '/v1/telemetry/ingest',
];

/**
 * Pure helper to record a search query into the recent search history list.
 * - Trims whitespace and ignores empty queries.
 * - Deduplicates case-insensitively while preserving the newest casing.
 * - Places the most recent query first and caps the list at maxItems (default 5).
 */
export function recordSearchQuery(
  existing: string[],
  rawQuery: string,
  maxItems = MAX_SEARCH_HISTORY
): string[] {
  const cleaned = rawQuery.trim();
  if (!cleaned) {
    return existing.slice(0, maxItems);
  }
  const normalizedTarget = cleaned.toLowerCase();
  const filtered = existing.filter(
    (item) => item.trim().length > 0 && item.trim().toLowerCase() !== normalizedTarget
  );
  return [cleaned, ...filtered].slice(0, maxItems);
}

/**
 * Pure helper to remove a single search query from the search history list.
 */
export function removeSearchQuery(existing: string[], queryToRemove: string): string[] {
  const normalizedTarget = queryToRemove.trim().toLowerCase();
  return existing.filter((item) => item.trim().toLowerCase() !== normalizedTarget);
}

