import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_DEP_EDGES,
  INITIAL_DEP_NODES,
  INITIAL_DEPLOYMENTS,
  INITIAL_DIAGRAMS,
  INITIAL_DOC_PAGES,
  INITIAL_PROJECTS,
  SAMPLE_AUTOGEN_SPECS,
} from '../data/portalData';
import {
  analyzeDependencyNode,
  autoGenerateApiEndpoints,
  buildBacklinksMap,
  buildDocSpeechScript,
  calculateReadingTime,
  classifyDocumentLength,
  computeReadingProgress,
  computeRemainingReadingTime,
  countWords,
  exportBundleToMarkdown,
  exportDocToMarkdown,
  extractTocHeadingsFromElements,
  extractTocHeadingsFromSnapshot,
  fetchLiveRepositoryStars,
  formatStarCount,
  getInitialRepositoryStars,
  matchDiagramNodeToDoc,
  parseMermaidThumbnailPreview,
  recordRecentlyViewed,
  resolveCrossReference,
  rollbackDeployment,
  summarizeSnapshotContent,
  triggerDeploymentPipeline,
  validateFeedbackSubmission,
} from './docUtils';
import type { RecentlyViewedItem, VersionedDocSnapshot } from '../types/docs';

test('buildBacklinksMap and resolveCrossReference connect Sphinx, Zensical, and Cargo docs', () => {
  const backlinks = buildBacklinksMap(INITIAL_DOC_PAGES);
  assert.ok((backlinks['helios-ringbuffer']?.length ?? 0) >= 2);
  assert.ok((backlinks['aether-mesh-routing']?.length ?? 0) >= 2);

  const resolved = resolveCrossReference('ref-helios-ring', INITIAL_DOC_PAGES);
  assert.ok(resolved);
  assert.equal(resolved.targetPage.id, 'helios-ringbuffer');
  assert.equal(resolved.targetPage.engine, 'cargo');
});

test('analyzeDependencyNode calculates direct dependencies, transitive impact, and acyclic check', () => {
  const analysis = analyzeDependencyNode('node-helios-ring', INITIAL_DEP_NODES, INITIAL_DEP_EDGES);
  assert.equal(analysis.hasCycle, false);
  assert.ok(analysis.directDependencies.some((n) => n.id === 'node-helios-wal'));
  assert.ok(analysis.directDependents.some((n) => n.id === 'node-aether-routing'));
  assert.ok(analysis.transitiveImpact.some((n) => n.id === 'node-pypulse'));
  assert.ok(analysis.transitiveImpact.some((n) => n.id === 'node-nexus'));
});

test('exportDocToMarkdown and exportBundleToMarkdown output frontmatter, Mermaid blocks, and cross-refs', () => {
  const project = INITIAL_PROJECTS[0];
  const page = INITIAL_DOC_PAGES[0];
  const md = exportDocToMarkdown(page, project, 'v1.2.0');
  assert.ok(md.includes('engine: "zensical"'));
  assert.ok(md.includes('version: "v1.2.0"'));
  assert.ok(md.includes('```mermaid'));
  assert.ok(md.includes('## Cross-References'));

  const bundle = exportBundleToMarkdown(INITIAL_PROJECTS.slice(0, 2), INITIAL_DOC_PAGES, {
    'aether-core': 'v1.1.1',
  });
  assert.ok(bundle.includes('# DocAtlas Offline Documentation Bundle'));
  assert.ok(bundle.includes('Aether Core (v1.1.1)'));
});

test('autoGenerateApiEndpoints parses OpenAPI JSON, Sphinx httpdomain, and Rustdoc routes', () => {
  const openapiRes = autoGenerateApiEndpoints(
    SAMPLE_AUTOGEN_SPECS['openapi-json'],
    'openapi-json',
    'nexus-gateway',
    'v1.2.0'
  );
  assert.equal(openapiRes.warnings.length, 0);
  assert.equal(openapiRes.endpoints.length, 2);

  const sphinxRes = autoGenerateApiEndpoints(
    SAMPLE_AUTOGEN_SPECS['sphinx-http'],
    'sphinx-http',
    'pypulse-sdk',
    'v3.2.0'
  );
  assert.equal(sphinxRes.warnings.length, 0);
  assert.equal(sphinxRes.endpoints.length, 2);
  assert.equal(sphinxRes.endpoints[0].sourceEngine, 'sphinx');

  const rustRes = autoGenerateApiEndpoints(
    SAMPLE_AUTOGEN_SPECS['rustdoc-routes'],
    'rustdoc-routes',
    'helios-runtime',
    'v1.4.0'
  );
  assert.equal(rustRes.warnings.length, 0);
  assert.equal(rustRes.endpoints.length, 2);
  assert.equal(rustRes.endpoints[0].sourceEngine, 'cargo');
});

test('triggerDeploymentPipeline and rollbackDeployment handle failure gates and instant rollback', () => {
  const afterFail = triggerDeploymentPipeline(INITIAL_DEPLOYMENTS, {
    projectId: 'aether-core',
    version: 'v1.2.2-rc1',
    engine: 'zensical',
    simulateFailure: true,
    triggeredBy: 'Test Runner',
  });
  assert.equal(afterFail[0].status, 'failed');
  // Previous active deployment stays active on gate failure
  assert.ok(afterFail.some((d) => d.id === 'dep-901' && d.status === 'active'));

  const { deployments: afterRollback, rolledBackTo } = rollbackDeployment(
    afterFail,
    'aether-core',
    'dep-894'
  );
  assert.ok(rolledBackTo);
  assert.equal(rolledBackTo.version, 'v1.1.1');
  assert.equal(afterRollback[0].status, 'active');
  assert.equal(afterRollback[0].version, 'v1.1.1');
  assert.equal(afterRollback[0].rollbackFromId, 'dep-894');
});

test('computeReadingProgress accurately maps scroll position and clamps bounds', () => {
  assert.equal(computeReadingProgress(0, 0, 2000, 800), 0);
  assert.equal(computeReadingProgress(700, 0, 2000, 800), 50);
  assert.equal(computeReadingProgress(1400, 0, 2000, 800), 100);
  assert.equal(computeReadingProgress(5000, 0, 2000, 800), 100);
  assert.equal(computeReadingProgress(-40, 0, 2000, 800), 0);
  // Short document completely visible in viewport
  assert.equal(computeReadingProgress(0, 0, 400, 800), 100);
});

test('validateFeedbackSubmission enforces non-empty title and detailed description', () => {
  const empty = validateFeedbackSubmission({ title: '  ', details: 'short' });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.title);
  assert.ok(empty.errors.details);

  const valid = validateFeedbackSubmission({
    title: 'Clarify failover_budget default',
    details: 'The YAML snippet omits the default value for drain_window when unset.',
  });
  assert.equal(valid.valid, true);
  assert.equal(Object.keys(valid.errors).length, 0);
});

test('matchDiagramNodeToDoc maps Mermaid node labels to their corresponding docs', () => {
  const ring = matchDiagramNodeToDoc('Helios RingBuffer v1.4', INITIAL_DOC_PAGES);
  assert.equal(ring?.id, 'helios-ringbuffer');

  const sphinx = matchDiagramNodeToDoc('PyPulse SDK v3.2 (Sphinx)', INITIAL_DOC_PAGES);
  assert.equal(sphinx?.id, 'pypulse-telemetry-client');

  const wal = matchDiagramNodeToDoc('WAL SegmentWriter', INITIAL_DOC_PAGES);
  assert.equal(wal?.id, 'helios-wal-storage');
});

test('calculateReadingTime computes estimated reading time at 200 WPM across snapshot prose', () => {
  const makeSnapshot = (wordsCount: number): VersionedDocSnapshot => ({
    version: 'v1.0.0',
    updatedAt: '2026-12-01',
    commitSha: 'abc1234',
    summary: '',
    rawSource: '',
    rawFormat: 'md',
    sections: [
      {
        id: 'sec-1',
        heading: '',
        body: Array.from({ length: wordsCount }, (_, i) => `word${i}`).join(' '),
      },
    ],
  });

  assert.equal(countWords('  one   two\nthree  '), 3);
  assert.equal(calculateReadingTime(makeSnapshot(0), 200).minutes, 1);
  assert.equal(calculateReadingTime(makeSnapshot(200), 200).minutes, 1);
  assert.equal(calculateReadingTime(makeSnapshot(200), 200).label, '1 min read');
  assert.equal(calculateReadingTime(makeSnapshot(201), 200).minutes, 2);
  assert.equal(calculateReadingTime(makeSnapshot(405), 200).minutes, 3);
  assert.equal(calculateReadingTime(makeSnapshot(405), 200).wordCount, 405);

  // Real portal snapshot reflects version differences dynamically
  const aetherDoc = INITIAL_DOC_PAGES.find((d) => d.id === 'aether-mesh-routing')!;
  const latestEst = calculateReadingTime(aetherDoc.snapshots['v1.2.0'], 200);
  const legacyEst = calculateReadingTime(aetherDoc.snapshots['v1.0.4'], 200);
  assert.ok(latestEst.wordCount > legacyEst.wordCount);
  assert.equal(latestEst.wpm, 200);
  assert.equal(latestEst.minutes, Math.max(1, Math.ceil(latestEst.wordCount / 200)));

  const contentSummary = summarizeSnapshotContent(aetherDoc.snapshots['v1.2.0']);
  assert.equal(contentSummary.sectionCount, 3);
  assert.ok(contentSummary.codeBlockCount >= 2);
  assert.equal(contentSummary.diagramCount, 1);

  assert.equal(classifyDocumentLength(120, { sectionCount: 1, codeBlockCount: 0, diagramCount: 0 }), 'Quick read');
  assert.equal(classifyDocumentLength(320, { sectionCount: 3, codeBlockCount: 2, diagramCount: 1 }), 'Standard guide');
  assert.equal(classifyDocumentLength(720, { sectionCount: 5, codeBlockCount: 3, diagramCount: 1 }), 'Deep dive');

  assert.equal(computeRemainingReadingTime(4, 0), '4 min total');
  assert.equal(computeRemainingReadingTime(4, 50), '~2 min left');
  assert.equal(computeRemainingReadingTime(4, 99), 'Finished');
});

test('extractTocHeadingsFromElements extracts ordered H2 and H3 headings and generates unique slugs', () => {
  const items = extractTocHeadingsFromElements([
    { tagName: 'H1', id: 'title', textContent: 'Ignored Page Title' },
    { tagName: 'H2', id: 'overview', textContent: 'Control Plane Topology' },
    { tagName: 'H3', id: '', textContent: 'EWMA Latency Scoring' },
    { tagName: 'H4', id: 'sub-detail', textContent: 'Ignored H4' },
    { tagName: 'H3', id: '', textContent: 'EWMA Latency Scoring' },
    { tagName: 'H2', id: 'policy-config', textContent: 'Declarative Policy Configuration' },
    { tagName: 'H3', id: 'drain-window', textContent: 'Drain Window Semantics' },
  ]);

  assert.deepEqual(items, [
    { id: 'overview', text: 'Control Plane Topology', level: 2 },
    { id: 'ewma-latency-scoring', text: 'EWMA Latency Scoring', level: 3 },
    { id: 'ewma-latency-scoring-2', text: 'EWMA Latency Scoring', level: 3 },
    { id: 'policy-config', text: 'Declarative Policy Configuration', level: 2 },
    { id: 'drain-window', text: 'Drain Window Semantics', level: 3 },
  ]);

  const aetherSnap = INITIAL_DOC_PAGES[0].snapshots['v1.2.0'];
  const snapToc = extractTocHeadingsFromSnapshot(aetherSnap);
  assert.ok(snapToc.some((h) => h.level === 2));
});

test('recordRecentlyViewed deduplicates by docId, keeps most recent first, and caps at 5 items', () => {
  const makeEntry = (idx: number): RecentlyViewedItem => ({
    docId: `doc-${idx}`,
    projectId: 'aether-core',
    title: `Document ${idx}`,
    projectName: 'Aether Core',
    version: 'v1.2.0',
    viewedAt: `2026-12-03T11:0${idx}:00Z`,
  });

  let history: RecentlyViewedItem[] = [];
  for (let i = 1; i <= 7; i += 1) {
    history = recordRecentlyViewed(history, makeEntry(i), 5);
  }

  assert.equal(history.length, 5);
  assert.deepEqual(
    history.map((h) => h.docId),
    ['doc-7', 'doc-6', 'doc-5', 'doc-4', 'doc-3']
  );

  // Revisiting doc-4 moves it to index 0 without duplicating
  history = recordRecentlyViewed(history, { ...makeEntry(4), version: 'v1.1.1' }, 5);
  assert.equal(history.length, 5);
  assert.deepEqual(
    history.map((h) => h.docId),
    ['doc-4', 'doc-7', 'doc-6', 'doc-5', 'doc-3']
  );
  assert.equal(history[0].version, 'v1.1.1');
});

test('buildDocSpeechScript generates natural spoken segments for title, sections, subsections, and admonitions', () => {
  const page = INITIAL_DOC_PAGES[0];
  const snap = page.snapshots['v1.2.0'];
  const script = buildDocSpeechScript(page.title, 'Aether Core', snap);

  assert.ok(script.segments.length >= 4);
  assert.equal(script.segments[0].id, 'intro');
  assert.ok(script.fullText.includes('Mesh Routing & Adaptive Failover'));
  assert.ok(script.fullText.includes('EWMA Latency Scoring'));
  assert.ok(script.totalWords > 200);
});

test('formatStarCount and fetchLiveRepositoryStars return live star counts and support custom API responses', async () => {
  assert.equal(formatStarCount(842), '842');
  assert.equal(formatStarCount(4820), '4.8k');
  assert.equal(formatStarCount(7000), '7k');

  const initialStars = getInitialRepositoryStars(INITIAL_PROJECTS);
  assert.equal(initialStars['aether-core'].stars, 4820);
  assert.equal(initialStars['aether-core'].formatted, '4.8k');
  assert.equal(initialStars['helios-runtime'].formatted, '7.3k');

  // Custom API fetcher overrides baseline with live stargazers_count
  const liveStars = await fetchLiveRepositoryStars(INITIAL_PROJECTS, async (slug) => {
    if (slug === 'org/aether-core') {
      return { stargazers_count: 5120, deltaToday: 34 };
    }
    return null;
  });

  assert.equal(liveStars['aether-core'].stars, 5120);
  assert.equal(liveStars['aether-core'].formatted, '5.1k');
  assert.equal(liveStars['aether-core'].source, 'live-api');
  assert.equal(liveStars['aether-core'].deltaToday, 34);
  assert.equal(liveStars['helios-runtime'].stars, 7340);
  assert.equal(liveStars['helios-runtime'].source, 'telemetry-feed');
});

test('parseMermaidThumbnailPreview extracts compact nodes and edges from flowchart and sequence Mermaid code', () => {
  for (const diag of INITIAL_DIAGRAMS) {
    const preview = parseMermaidThumbnailPreview(diag.mermaidCode);
    assert.ok(preview.nodes.length >= 2, `Expected >= 2 thumbnail nodes for ${diag.id}`);
    assert.ok(preview.edges.length >= 1, `Expected >= 1 thumbnail edge for ${diag.id}`);
    if (diag.kind === 'sequence') {
      assert.equal(preview.diagramType, 'sequence');
    } else {
      assert.equal(preview.diagramType, 'flowchart');
    }
  }
});



