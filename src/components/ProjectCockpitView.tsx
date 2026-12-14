import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Boxes,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  GitBranch,
  Layers,
  Loader2,
  Network,
  Radar,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { RegistryDocument, RegistryProject, SourceSummary } from '../server/registry';

type CockpitTab =
  | 'overview'
  | 'findings'
  | 'architecture'
  | 'docs'
  | 'api'
  | 'adrs'
  | 'radar'
  | 'releases'
  | 'evidence';

const TABS: Array<{ id: CockpitTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'findings', label: 'Findings' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'docs', label: 'Documentation' },
  { id: 'api', label: 'API' },
  { id: 'adrs', label: 'ADRs' },
  { id: 'radar', label: 'Radar' },
  { id: 'releases', label: 'Releases' },
  { id: 'evidence', label: 'Evidence' },
];

function countLabel(value: number, singular: string, plural = `${singular}s`): string {
  return `${value} ${value === 1 ? singular : plural}`;
}

function StatusBadge({ source }: { source: SourceSummary }) {
  const tone =
    source.status === 'ok'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
      : source.status === 'missing'
        ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
        : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tone}`}>
      {source.status === 'ok' ? (
        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
      ) : (
        <ShieldCheck className="w-3 h-3" aria-hidden="true" />
      )}
      {source.id}
    </span>
  );
}

function SourceStatusList({ project }: { project: RegistryProject }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {project.sources.map((source) => (
        <StatusBadge key={source.id} source={source} />
      ))}
    </div>
  );
}

function ProjectCard({
  project,
  active,
  onSelect,
}: {
  project: RegistryProject;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`text-left rounded-2xl border p-4 transition-all ${
        active
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-border)]'
          : 'border-slate-200 bg-white/70 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.03]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{project.project.name}</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
            {project.project.id} · {project.project.layer} · {project.project.version}
          </p>
        </div>
        <Boxes className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-300">
          {countLabel(project.architecture?.nodeCount ?? 0, 'node')}
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-300">
          {countLabel(project.markdown?.totalFiles ?? 0, 'doc')}
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-300">
          {countLabel(project.openapi?.operationCount ?? 0, 'API op')}
        </span>
      </div>
    </button>
  );
}

export function ProjectCockpitView() {
  const [registry, setRegistry] = useState<RegistryDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const [tab, setTab] = useState<CockpitTab>('overview');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch('/api/registry');
        if (!response.ok) return;
        const data = (await response.json()) as RegistryDocument;
        if (active) setRegistry(data);
      } catch {
        // Fall back to an empty registry when the API is unavailable (offline/static).
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const projects = registry?.projects ?? [];
  const project = useMemo(
    () =>
      projects.find((item) => item.project.id === selectedId) ??
      projects[0] ??
      null,
    [projects, selectedId],
  );

  if (loading) {
    return (
      <section className="rounded-[24px] glass-surface p-8 space-y-3" aria-labelledby="cockpit-empty-title">
        <h1 id="cockpit-empty-title" className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Project Cockpit
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Loading registered projects from the server...
        </p>
        <Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-hidden="true" />
      </section>
    );
  }

  if (!project) {
    return (
      <section className="rounded-[24px] glass-surface p-8 space-y-3" aria-labelledby="cockpit-empty-title">
        <h1 id="cockpit-empty-title" className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Project Cockpit
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No documentation manifests are registered yet. Add a <code className="font-mono text-xs">docs.manifest.json</code> to a project and run the registration command.
        </p>
        <pre className="rounded-xl glass-inset px-3 py-2 text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
          bun scripts/register-docs.ts --manifest ../my-app/docs.manifest.json
        </pre>
      </section>
    );
  }

  const command = `bun scripts/register-docs.ts --manifest ${project.manifestPath}`;
  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access is optional.
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="project-cockpit-title">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <h1 id="project-cockpit-title" className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Project Cockpit
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            One view for architecture, documentation, API contracts, ADRs, radar, releases, and provenance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full glass-inset px-3 py-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
            {countLabel(projects.length, 'project')} registered
          </span>
          <button
            type="button"
            onClick={() => void copyCommand()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-contrast)]"
          >
            <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
            {copied ? 'Copied' : 'Copy register command'}
          </button>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-2" aria-label="Registered projects">
          {projects.map((item) => (
            <ProjectCard
              key={item.project.id}
              project={item}
              active={item.project.id === project.project.id}
              onSelect={() => {
                setSelectedId(item.project.id);
                setTab('overview');
              }}
            />
          ))}
        </aside>

        <div className="space-y-4 min-w-0">
          <article className="rounded-[24px] glass-surface p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {project.project.name}
                  </h2>
                  <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                    {project.project.layer}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                    {project.project.engagementTier}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                    {project.project.licensePosture}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
                  {project.project.description ?? 'No description registered.'}
                </p>
              </div>
              <SourceStatusList project={project} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Stat icon={Network} label="Architecture" value={String(project.architecture?.nodeCount ?? 0)} hint={`${project.architecture?.edgeCount ?? 0} edges`} />
              <Stat icon={BookOpen} label="Documents" value={String(project.markdown?.totalFiles ?? 0)} hint={`${project.markdown?.mermaidBlocks ?? 0} Mermaid`} />
              <Stat icon={FileCode2} label="API operations" value={String(project.openapi?.operationCount ?? 0)} hint={`${project.openapi?.pathCount ?? 0} paths`} />
              <Stat icon={ShieldCheck} label="ADRs" value={String(project.adrs?.total ?? 0)} hint="registered" />
            </div>

            <div className="flex flex-wrap gap-2 text-[11px]">
              {project.links?.docuverse && (
                <a href={project.links.docuverse} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full glass-inset px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" /> Open Docuverse
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
              {project.links?.ossRadar && (
                <a href={project.links.ossRadar} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full glass-inset px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200">
                  <Radar className="w-3.5 h-3.5" aria-hidden="true" /> Open OSS Radar
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
              {project.links?.pcSitemap && (
                <a href={project.links.pcSitemap} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full glass-inset px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200">
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" /> Open pc_sitemap
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </article>

          <div className="flex gap-1 p-1 rounded-2xl glass-inset overflow-x-auto" role="tablist" aria-label="Project cockpit sections">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`shrink-0 px-3 py-1.5 text-[11px] font-semibold rounded-xl transition-colors ${
                  tab === item.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <article className="rounded-[24px] glass-surface p-5 min-h-[360px]">
            {tab === 'overview' && <OverviewTab project={project} />}
            {tab === 'findings' && <FindingsTab project={project} />}
            {tab === 'architecture' && <ArchitectureTab project={project} />}
            {tab === 'docs' && <DocsTab project={project} />}
            {tab === 'api' && <ApiTab project={project} />}
            {tab === 'adrs' && <AdrsTab project={project} />}
            {tab === 'radar' && <RadarTab project={project} />}
            {tab === 'releases' && <ReleasesTab project={project} />}
            {tab === 'evidence' && <EvidenceTab project={project} />}
          </article>
        </div>
      </div>
    </section>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Network;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl glass-inset p-3">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
        {label}
      </div>
      <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{value}</div>
      <div className="text-[10px] text-slate-500 dark:text-slate-400">{hint}</div>
    </div>
  );
}

type FindingSeverity = 'P0' | 'P1' | 'P2' | 'INFO';

interface Finding {
  severity: FindingSeverity;
  title: string;
  detail: string;
  evidence: string;
}

function buildFindings(project: RegistryProject): Finding[] {
  const findings: Finding[] = [];
  const missingSources = project.sources.filter((source) => source.status !== 'ok');
  if (missingSources.length > 0) {
    findings.push({
      severity: 'P1',
      title: 'Registration is incomplete',
      detail: `${missingSources.length} source${missingSources.length === 1 ? '' : 's'} are missing or failed. The cockpit cannot claim full project coverage.`,
      evidence: missingSources.map((source) => `${source.id}:${source.status}`).join(', '),
    });
  }
  if (!project.architecture) {
    findings.push({
      severity: 'P1',
      title: 'No Architecture IR registered',
      detail: 'Architecture, trust zones, and evidence cannot be verified from a pc_sitemap graph.',
      evidence: 'docs.manifest.json',
    });
  } else {
    const nodesWithoutEvidence = project.architecture.nodes.filter((node) => node.evidenceCount === 0).length;
    if (nodesWithoutEvidence > 0) {
      findings.push({
        severity: 'P1',
        title: 'Architecture nodes lack source evidence',
        detail: `${nodesWithoutEvidence} of ${project.architecture.nodeCount} nodes have no file:line evidence. The graph is not fully source-backed.`,
        evidence: project.architecture.schemaVersion,
      });
    }
    if (project.architecture.edgeCount === 0) {
      findings.push({
        severity: 'P2',
        title: 'Architecture graph has no edges',
        detail: 'Nodes are present, but there are no CALLS, NAVIGATES, READS, WRITES, or COVERED_BY relationships.',
        evidence: project.architecture.schemaVersion,
      });
    }
  }
  if (!project.markdown || project.markdown.totalFiles === 0) {
    findings.push({
      severity: 'P1',
      title: 'No Markdown documentation registered',
      detail: 'The cockpit has no narrative documentation to review.',
      evidence: 'docs.manifest.json',
    });
  }
  if (!project.openapi) {
    findings.push({
      severity: 'P2',
      title: 'No OpenAPI contract registered',
      detail: 'API operations and contract coverage are unavailable for this project.',
      evidence: 'docs.manifest.json',
    });
  }
  if (!project.adrs || project.adrs.total === 0) {
    findings.push({
      severity: 'P2',
      title: 'No ADR register registered',
      detail: 'Architecture decisions and their status cannot be reviewed from the cockpit.',
      evidence: 'docs.manifest.json',
    });
  }
  if (!project.commit) {
    findings.push({
      severity: 'P1',
      title: 'Commit SHA is missing',
      detail: 'Evidence cannot be tied to an exact repository revision.',
      evidence: 'registry provenance',
    });
  }
  if (findings.length === 0) {
    findings.push({
      severity: 'INFO',
      title: 'Source-backed registration is complete',
      detail: 'Architecture, documentation, API, ADR, and provenance sources are present.',
      evidence: project.manifestPath,
    });
  }
  return findings;
}

function severityTone(severity: FindingSeverity): string {
  if (severity === 'P0') return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800';
  if (severity === 'P1') return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
  if (severity === 'P2') return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
}

function FindingsTab({ project }: { project: RegistryProject }) {
  const findings = buildFindings(project);
  const blockers = findings.filter((finding) => finding.severity === 'P0' || finding.severity === 'P1');
  const verdict =
    blockers.length === 0
      ? 'Registered and source-backed for the current cockpit scope.'
      : `Registered, but not release-ready: ${blockers.length} blocking finding${blockers.length === 1 ? '' : 's'} remain.`;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--accent)]">Verdict</div>
        <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-900 dark:text-slate-100">{verdict}</p>
        <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300">
          Conclusion first. The findings below are derived from the registered manifest, Architecture IR, and source inventory.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-full glass-inset px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
        >
          <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
          Print findings
        </button>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {findings.length} finding{findings.length === 1 ? '' : 's'} · {blockers.length} blocking
        </span>
      </div>

      <ol className="space-y-2">
        {findings.map((finding, index) => (
          <li key={`${finding.severity}-${finding.title}`} className="flex gap-3 rounded-2xl glass-inset p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white dark:bg-white dark:text-slate-900">
              {index + 1}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${severityTone(finding.severity)}`}>
                  {finding.severity}
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{finding.title}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{finding.detail}</p>
              <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">
                Evidence: {finding.evidence}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl glass-inset p-3">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Facts</h3>
          <dl className="mt-2 space-y-1.5 text-[11px]">
            <Fact label="Project" value={project.project.id} />
            <Fact label="Layer" value={project.project.layer} />
            <Fact label="Tier" value={project.project.engagementTier} />
            <Fact label="License posture" value={project.project.licensePosture} />
            <Fact label="Commit" value={project.commit ?? 'not recorded'} />
          </dl>
        </div>
        <div className="rounded-2xl glass-inset p-3">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Coverage</h3>
          <dl className="mt-2 space-y-1.5 text-[11px]">
            <Fact label="Architecture nodes" value={String(project.architecture?.nodeCount ?? 0)} />
            <Fact label="Evidence references" value={String(project.architecture?.evidenceCount ?? 0)} />
            <Fact label="Markdown documents" value={String(project.markdown?.totalFiles ?? 0)} />
            <Fact label="API operations" value={String(project.openapi?.operationCount ?? 0)} />
            <Fact label="ADR records" value={String(project.adrs?.total ?? 0)} />
          </dl>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="font-mono text-slate-800 dark:text-slate-200 text-right break-all">{value}</dd>
    </div>
  );
}

function OverviewTab({ project }: { project: RegistryProject }) {
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Registered sources</h3>
      <div className="space-y-2">
        {project.sources.map((source) => (
          <div key={source.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl glass-inset px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{source.id}</p>
              <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">
                {source.kind} · {source.path}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {source.counts && (
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {Object.entries(source.counts).map(([key, value]) => `${key}:${value}`).join(' · ')}
                </span>
              )}
              <StatusBadge source={source} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="rounded-xl glass-inset p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Manifest</p>
          <p className="mt-1 font-mono text-[10px] break-all text-slate-700 dark:text-slate-300">{project.manifestPath}</p>
        </div>
        <div className="rounded-xl glass-inset p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Commit</p>
          <p className="mt-1 font-mono text-[10px] break-all text-slate-700 dark:text-slate-300">{project.commit ?? 'not recorded'}</p>
        </div>
      </div>
    </div>
  );
}

function ArchitectureTab({ project }: { project: RegistryProject }) {
  const architecture = project.architecture;
  if (!architecture) {
    return <EmptyState label="No pc_sitemap Architecture IR registered." />;
  }
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-3 gap-3">
        <MiniStat label="Schema" value={architecture.schemaVersion} />
        <MiniStat label="Generated" value={architecture.generatedAt ?? 'unknown'} />
        <MiniStat label="Evidence" value={`${architecture.evidenceCount} refs`} />
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Node kinds</h3>
          <div className="mt-2 space-y-1.5">
            {Object.entries(architecture.nodeKinds).map(([kind, count]) => (
              <div key={kind} className="flex items-center justify-between rounded-lg glass-inset px-2.5 py-1.5 text-[11px]">
                <span className="font-mono text-slate-700 dark:text-slate-300">{kind}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{count}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Trust zones</h3>
          <div className="mt-2 space-y-1.5">
            {Object.entries(architecture.trustZones).map(([zone, count]) => (
              <div key={zone} className="flex items-center justify-between rounded-lg glass-inset px-2.5 py-1.5 text-[11px]">
                <span className="font-mono text-slate-700 dark:text-slate-300">{zone}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div>
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Nodes</h3>
        <div className="mt-2 max-h-[320px] overflow-y-auto rounded-xl border border-slate-200/70 dark:border-white/10">
          {architecture.nodes.slice(0, 80).map((node) => (
            <div key={node.id} className="flex items-start justify-between gap-3 px-3 py-2 border-b border-slate-200/60 dark:border-white/5 last:border-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">{node.label}</p>
                <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">{node.id}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-slate-600 dark:bg-white/10 dark:text-slate-300">{node.kind}</span>
                <span className="font-mono text-[9px] text-slate-500 dark:text-slate-400">{node.evidenceCount} ev</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DocsTab({ project }: { project: RegistryProject }) {
  if (!project.markdown) return <EmptyState label="No Markdown sources registered." />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <span>{countLabel(project.markdown.totalFiles, 'document')}</span>
        <span>·</span>
        <span>{countLabel(project.markdown.mermaidBlocks, 'Mermaid block')}</span>
      </div>
      <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-200/70 dark:border-white/10">
        {project.markdown.files.map((file) => (
          <div key={file.path} className="flex items-start justify-between gap-3 px-3 py-2 border-b border-slate-200/60 dark:border-white/5 last:border-0">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">{file.title}</p>
              <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">{file.path}</p>
            </div>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">{Math.round(file.sizeBytes / 1024)} KB</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ApiTab({ project }: { project: RegistryProject }) {
  if (!project.openapi) return <EmptyState label="No OpenAPI source registered." />;
  return (
    <div className="space-y-3">
      <p className="text-[11px] text-slate-600 dark:text-slate-400">
        {project.openapi.title} · v{project.openapi.version} · {countLabel(project.openapi.operationCount, 'operation')}
      </p>
      <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-200/70 dark:border-white/10">
        {project.openapi.operations.map((operation) => (
          <div key={`${operation.method}:${operation.path}`} className="flex items-center gap-2 px-3 py-2 border-b border-slate-200/60 dark:border-white/5 last:border-0">
            <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--accent)]">{operation.method}</span>
            <span className="font-mono text-[10px] text-slate-800 dark:text-slate-200 break-all">{operation.path}</span>
            {operation.operationId && <span className="ml-auto font-mono text-[9px] text-slate-500 dark:text-slate-400">{operation.operationId}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function AdrsTab({ project }: { project: RegistryProject }) {
  if (!project.adrs) return <EmptyState label="No ADR register registered." />;
  return (
    <div className="space-y-2">
      {project.adrs.records.map((record) => (
        <div key={record.id} className="rounded-xl glass-inset px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-bold text-[var(--accent)]">{record.id}</span>
            <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">{record.title}</span>
            <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">{record.status}</span>
          </div>
          <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">{record.path}</p>
        </div>
      ))}
    </div>
  );
}

function RadarTab({ project }: { project: RegistryProject }) {
  return (
    <div className="space-y-3">
      <div className="rounded-2xl glass-inset p-4">
        <div className="flex items-center gap-2">
          <Radar className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Technology radar</h3>
        </div>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
          OSS Radar owns repository discovery, license policy, SBOM, and adoption decisions. This cockpit links to the radar surface instead of duplicating it.
        </p>
        {project.links?.ossRadar ? (
          <a href={project.links.ossRadar} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-contrast)]">
            Open OSS Radar <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        ) : (
          <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-400">No OSS Radar link registered.</p>
        )}
      </div>
    </div>
  );
}

function ReleasesTab({ project }: { project: RegistryProject }) {
  return (
    <div className="space-y-3">
      <div className="rounded-2xl glass-inset p-4">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Releases and deployment</h3>
        </div>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
          Release and deployment records are owned by Docuverse and the project release workflow. Register a releases source when generated metadata is available.
        </p>
        <p className="mt-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
          current version: {project.project.version}
        </p>
      </div>
    </div>
  );
}

function EvidenceTab({ project }: { project: RegistryProject }) {
  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <MiniStat label="Manifest" value={project.manifestPath} />
        <MiniStat label="Project root" value={project.root} />
        <MiniStat label="Commit" value={project.commit ?? 'not recorded'} />
        <MiniStat label="Generated" value={project.generatedAt} />
      </div>
      <div className="space-y-2">
        {project.sources.map((source) => (
          <div key={source.id} className="rounded-xl glass-inset px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{source.id}</span>
              <StatusBadge source={source} />
            </div>
            <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">
              {source.kind} · {source.path}
            </p>
            {source.detail && <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-400">{source.detail}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl glass-inset p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 font-mono text-[10px] break-all text-slate-700 dark:text-slate-300">{value}</p>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
      <Activity className="w-5 h-5 text-slate-400" aria-hidden="true" />
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}
