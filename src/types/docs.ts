export type DocEngine = 'zensical' | 'sphinx' | 'cargo' | 'openapi';

export type WorkspaceView =
  | 'docs'
  | 'workspace'
  | 'cockpit'
  | 'api'
  | 'diagrams'
  | 'stack'
  | 'dependencies'
  | 'git'
  | 'releases'
  | 'deployments'
  | 'search'
  | 'admin'
  | 'team'
  | 'tenant';

export type AccentTheme = 'cobalt' | 'emerald' | 'amber' | 'contrast';

export type FontScale = 'compact' | 'standard' | 'large';

export type ReadingMeasure = 'standard' | 'wide';

export type DocLayoutType = 'standard' | 'split' | 'focused';

export interface ThemePreferences {
  mode: 'light' | 'dark';
  accent: AccentTheme;
  fontScale: FontScale;
  measure: ReadingMeasure;
  layout: DocLayoutType;
}

export interface DocFeedbackItem {
  id: string;
  docId: string;
  projectId: string;
  version: string;
  kind: 'suggest-edit' | 'report-issue';
  sectionHeading?: string;
  title: string;
  details: string;
  createdAt: string;
}

export interface ProjectVersion {
  version: string;
  releasedAt: string;
  status: 'latest' | 'supported' | 'deprecated';
  commitSha: string;
  docCoverage: number;
  breakingChanges: number;
}

export interface ProjectRepo {
  id: string;
  name: string;
  slug: string;
  engine: DocEngine;
  language: string;
  repositoryUrl: string;
  defaultBranch: string;
  description: string;
  maintainers: string[];
  versions: ProjectVersion[];
  latestVersion: string;
  modulesTracked: number;
  lastSyncedAt: string;
}

export interface CrossRefTarget {
  refId: string;
  label: string;
  syntax: string;
  targetDocId: string;
  targetProjectId: string;
  targetEngine: DocEngine;
  targetVersion: string;
  summary: string;
}

export interface DocAdmonition {
  kind: 'note' | 'warning' | 'tip' | 'deprecated';
  title: string;
  body: string;
}

export interface CodeTab {
  label: string;
  language: string;
  code: string;
}

export interface CargoSymbolItem {
  kind: 'struct' | 'trait' | 'fn' | 'enum' | 'impl';
  signature: string;
  stability: 'Stable' | 'Unstable' | 'Feature-gated';
  featureFlag?: string;
  description: string;
  methods?: {
    signature: string;
    summary: string;
  }[];
  sourceSnippet: string;
}

export interface SphinxMemberItem {
  directive: 'class' | 'method' | 'function' | 'attribute';
  qualifiedName: string;
  signature: string;
  summary: string;
  params: { name: string; type: string; description: string }[];
  returns?: { type: string; description: string };
  raises?: { type: string; description: string }[];
  intersphinxRef?: string;
}

export interface DocSubsection {
  id: string;
  heading: string;
  body: string;
}

export interface TocHeadingItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface ReadingTimeEstimate {
  minutes: number;
  wordCount: number;
  wpm: number;
  label: string;
}

export interface DocSection {
  id: string;
  heading: string;
  body: string;
  subsections?: DocSubsection[];
  admonition?: DocAdmonition;
  codeTabs?: CodeTab[];
  mermaidCode?: string;
  mermaidTitle?: string;
  cargoSymbols?: CargoSymbolItem[];
  sphinxMembers?: SphinxMemberItem[];
  inlineRefs?: string[];
}

export interface VersionedDocSnapshot {
  version: string;
  updatedAt: string;
  commitSha: string;
  summary: string;
  versionNotice?: string;
  sections: DocSection[];
  rawSource: string;
  rawFormat: 'md' | 'rst' | 'rs';
}

export interface DocPage {
  id: string;
  projectId: string;
  engine: DocEngine;
  category: string;
  title: string;
  path: string;
  readTimeMin: number;
  symbols: string[];
  tags: string[];
  outboundRefs: CrossRefTarget[];
  sensitivity?: 'public' | 'internal';
  snapshots: Record<string, VersionedDocSnapshot>;
}

export interface ApiParam {
  name: string;
  in: 'path' | 'query' | 'header' | 'body';
  type: string;
  required: boolean;
  description: string;
  example: string;
}

export interface ApiEndpoint {
  id: string;
  projectId: string;
  version: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  summary: string;
  description: string;
  sourceEngine: DocEngine;
  sourceOrigin: string;
  auth: string;
  deprecated?: boolean;
  params: ApiParam[];
  requestExample?: string;
  responseStatus: number;
  responseExample: string;
  relatedDocId?: string;
}

export interface DiagramItem {
  id: string;
  title: string;
  projectId: string;
  kind: 'architecture' | 'sequence' | 'dataflow';
  version: string;
  description: string;
  updatedAt: string;
  mermaidCode: string;
  linkedDocIds: string[];
  tags?: string[];
}

export interface DependencyNode {
  id: string;
  label: string;
  projectId: string;
  engine: DocEngine;
  version: string;
  layer: 'client' | 'gateway' | 'core' | 'runtime';
  x: number;
  y: number;
  docId: string;
  status: 'synced' | 'drift' | 'pinned';
  description: string;
}

export interface DependencyEdge {
  from: string;
  to: string;
  constraint: string;
  kind: 'runtime' | 'protocol' | 'intersphinx' | 'ffi';
}

export interface GitDiffLine {
  type: 'context' | 'add' | 'remove';
  oldNum?: number;
  newNum?: number;
  content: string;
}

export interface GitCommit {
  sha: string;
  shortSha: string;
  parentSha: string;
  projectId: string;
  branch: string;
  tag?: string;
  author: string;
  authorEmail: string;
  date: string;
  message: string;
  docImpact: 'Updated docs' | 'API schema' | 'Release tag' | 'Cross-ref fix';
  filesChanged: {
    path: string;
    additions: number;
    deletions: number;
    diff: GitDiffLine[];
  }[];
  relatedDocId?: string;
}

export interface ReleaseEntry {
  id: string;
  projectId: string;
  version: string;
  previousVersion?: string;
  date: string;
  tagSha: string;
  status: 'latest' | 'supported' | 'deprecated';
  summary: string;
  highlights: {
    type: 'Breaking' | 'Added' | 'Changed' | 'Fixed' | 'Deprecated';
    text: string;
    moduleRef?: string;
    docId?: string;
  }[];
  migrationNote?: string;
}

export interface PipelineStage {
  name: string;
  status: 'passed' | 'failed' | 'skipped' | 'running';
  durationSec: number;
  detail: string;
}

export interface DeploymentRecord {
  id: string;
  projectId: string;
  version: string;
  commitSha: string;
  engine: DocEngine;
  environment: 'production' | 'staging';
  status: 'active' | 'healthy' | 'failed' | 'rolled-back';
  triggeredBy: string;
  startedAt: string;
  durationSec: number;
  indexedDocs: number;
  brokenRefs: number;
  rollbackFromId?: string;
  failureReason?: string;
  stages: PipelineStage[];
}

export type SearchDocType = 'guide' | 'reference' | 'api' | 'diagram' | 'changelog';

export type SearchDateRange = 'all' | '7d' | '30d' | '90d' | 'older';

export interface SearchDocument {
  id: string;
  kind: 'doc' | 'api' | 'diagram' | 'changelog';
  docType: SearchDocType;
  projectId: string;
  projectName: string;
  engine: DocEngine;
  version: string;
  updatedAt: string;
  isLatestVersion?: boolean;
  title: string;
  subtitle: string;
  body: string;
  symbols: string[];
  targetView: WorkspaceView;
  targetId: string;
}

export interface SearchResult {
  doc: SearchDocument;
  score: number;
  snippet: string;
  matchedTerms: string[];
}

export interface SearchIndexStats {
  totalDocuments: number;
  uniqueTokens: number;
  byEngine: Record<DocEngine, number>;
  lastBuiltAt: string;
  buildDurationMs: number;
}

export interface RecentlyViewedItem {
  docId: string;
  projectId: string;
  title: string;
  projectName: string;
  version: string;
  viewedAt: string;
}

export type VisualChangelogChangeType = 'added' | 'changed' | 'breaking' | 'deprecated' | 'unchanged';

export interface VisualChangelogNode {
  id: string;
  label: string;
  subtitle: string;
  role: 'actor' | 'usecase' | 'component' | 'gateway' | 'runtime';
  change: VisualChangelogChangeType;
  x: number;
  y: number;
  beforeNote: string;
  afterNote: string;
  docId?: string;
}

export interface VisualChangelogEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  change: VisualChangelogChangeType;
  dashed?: boolean;
}

export interface VisualChangelogEntry {
  id: string;
  releaseId: string;
  projectId: string;
  version: string;
  previousVersion: string;
  summary: string;
  architectureNodes: VisualChangelogNode[];
  architectureEdges: VisualChangelogEdge[];
  useCaseNodes: VisualChangelogNode[];
  useCaseEdges: VisualChangelogEdge[];
}

