import { useState } from 'react';
import { ArrowUpRight, Download, GitCompareArrows } from 'lucide-react';
import type { ProjectRepo, ReleaseEntry, VisualChangelogEntry } from '../types/docs';
import { VisualChangelogPanel } from './VisualChangelogPanel';

interface ReleasesViewProps {
  projects: ProjectRepo[];
  releases: ReleaseEntry[];
  visualChangelogs: VisualChangelogEntry[];
  darkMode: boolean;
  onSwitchProjectVersion: (projectId: string, version: string, docId?: string) => void;
  onDownloadReleaseNotes: (release: ReleaseEntry, projectName: string) => void;
}

export function ReleasesView({
  projects,
  releases,
  visualChangelogs,
  darkMode,
  onSwitchProjectVersion,
  onDownloadReleaseNotes,
}: ReleasesViewProps) {
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [selectedVisualId, setSelectedVisualId] = useState<string>(
    visualChangelogs[0]?.id ?? ''
  );
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const visualByReleaseId = new Map(visualChangelogs.map((v) => [v.releaseId, v]));

  const filteredReleases = releases.filter(
    (r) => projectFilter === 'all' || r.projectId === projectFilter
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Version Tracking, Changelogs & Release Notes
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Automated semantic version matrix across every documentation module, interactive visual architecture & use-case changelogs, and migration guidance.
          </p>
        </div>

        <div>
          <label htmlFor="releases-project-filter" className="sr-only">
            Filter releases by repository
          </label>
          <select
            id="releases-project-filter"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3.5 py-2 text-xs glass-inset rounded-full text-slate-800 dark:text-slate-100"
          >
            <option value="all">All Repositories</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Interactive Visual Changelog (Architecture & Use-Case Diagrams) */}
      {visualChangelogs.length > 0 && (
        <VisualChangelogPanel
          entries={visualChangelogs}
          projects={projects}
          selectedEntryId={selectedVisualId}
          darkMode={darkMode}
          onSelectEntry={setSelectedVisualId}
          onNavigateDoc={onSwitchProjectVersion}
        />
      )}

      {/* Automated Version Tracking Matrix */}
      <section aria-label="Automated version tracking matrix" className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Automated Module Version Matrix
        </h2>
        <div className="overflow-x-auto rounded-[24px] glass-surface">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/40 dark:bg-white/[0.03] border-b border-slate-200/60 dark:border-white/10 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-3 px-4 font-medium">Repository</th>
                <th className="py-3 px-4 font-medium">Engine</th>
                <th className="py-3 px-4 font-medium">Tracked Versions</th>
                <th className="py-3 px-4 font-medium text-right">Modules</th>
                <th className="py-3 px-4 font-medium text-right">Latest Coverage</th>
                <th className="py-3 px-4 font-medium text-right">Last Synced</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {projects.map((project) => {
                const latestMeta = project.versions[0];
                return (
                  <tr
                    key={project.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {project.name}
                      </span>
                      <span className="block font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {project.slug}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                      {project.engine}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {project.versions.map((ver) => (
                          <button
                            key={ver.version}
                            type="button"
                            onClick={() => onSwitchProjectVersion(project.id, ver.version)}
                            className="font-mono text-xs text-[var(--accent)] hover:underline whitespace-nowrap"
                          >
                            {ver.version}
                            {ver.status === 'latest' ? ' (latest)' : ''}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {project.modulesTracked}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                      {latestMeta?.docCoverage ?? 95}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {project.lastSyncedAt}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Release Notes & Changelogs Feed */}
      <section aria-label="Changelogs and release notes" className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Changelogs & Release Notes
        </h2>

        <div className="space-y-4">
          {filteredReleases.map((release) => {
            const proj = projectMap.get(release.projectId);
            const visualMatch = visualByReleaseId.get(release.id);
            return (
              <article
                key={release.id}
                className="p-6 rounded-[26px] glass-surface space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {proj?.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{release.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">tag {release.tagSha}</span>
                      {release.previousVersion && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            diff {release.previousVersion} → {release.version}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-50">
                      {release.version}{' '}
                      <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                        ({release.status})
                      </span>
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {visualMatch && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVisualId(visualMatch.id);
                          document
                            .querySelector('[data-testid="visual-changelog-panel"]')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] hover:opacity-90 m3-interactive whitespace-nowrap"
                      >
                        <GitCompareArrows className="w-3.5 h-3.5" />
                        Visual diff
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSwitchProjectVersion(release.projectId, release.version)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
                    >
                      Browse {release.version} docs
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadReleaseNotes(release, proj?.name ?? release.projectId)}
                      aria-label={`Export ${proj?.name} ${release.version} release notes as Markdown`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      .md
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300">{release.summary}</p>

                <ul className="space-y-2 text-sm">
                  {release.highlights.map((item, idx) => (
                    <li key={idx} className="flex flex-wrap items-baseline gap-2">
                      <span
                        className={`font-mono text-xs font-semibold w-24 shrink-0 ${
                          item.type === 'Breaking'
                            ? 'text-red-700 dark:text-red-400'
                            : item.type === 'Deprecated'
                            ? 'text-amber-700 dark:text-amber-400'
                            : item.type === 'Added'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {item.type}
                      </span>
                      <span className="text-slate-700 dark:text-slate-300 flex-1 min-w-[200px]">
                        {item.text}
                      </span>
                      {item.docId && (
                        <button
                          type="button"
                          onClick={() =>
                            onSwitchProjectVersion(release.projectId, release.version, item.docId)
                          }
                          className="text-xs font-mono text-[var(--accent)] hover:underline whitespace-nowrap"
                        >
                          {item.moduleRef ?? 'View doc'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>

                {release.migrationNote && (
                  <div className="p-3.5 rounded-md border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/60 dark:bg-amber-950/25 text-xs text-amber-950 dark:text-amber-100">
                    <span className="font-semibold mr-1.5">Migration note:</span>
                    {release.migrationNote}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
