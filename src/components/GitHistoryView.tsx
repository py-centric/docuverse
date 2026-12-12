import { useState } from 'react';
import { ArrowUpRight, GitCommitHorizontal, Tag } from 'lucide-react';
import type { GitCommit, ProjectRepo } from '../types/docs';

interface GitHistoryViewProps {
  commits: GitCommit[];
  projects: ProjectRepo[];
  initialProjectFilter?: string;
  onNavigateDoc: (docId: string, projectId: string) => void;
}

export function GitHistoryView({
  commits,
  projects,
  initialProjectFilter = 'all',
  onNavigateDoc,
}: GitHistoryViewProps) {
  const [projectFilter, setProjectFilter] = useState(initialProjectFilter);
  const [selectedSha, setSelectedSha] = useState(commits[0]?.sha ?? '');
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const filtered = commits.filter(
    (c) => projectFilter === 'all' || c.projectId === projectFilter
  );
  const activeCommit =
    filtered.find((c) => c.sha === selectedSha) ?? filtered[0] ?? commits[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Git Log History & Documentation Diffs
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Trace documentation commits, version tags, intersphinx updates, and schema diffs across integrated repositories.
          </p>
        </div>

        <div>
          <label htmlFor="git-repo-filter" className="sr-only">
            Filter git history by repository
          </label>
          <select
            id="git-repo-filter"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3.5 py-2 text-xs glass-inset rounded-full text-slate-800 dark:text-slate-100"
          >
            <option value="all">All Repositories ({commits.length} commits)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
        {/* Commit Timeline List */}
        <div className="rounded-[24px] glass-surface divide-y divide-slate-200/60 dark:divide-white/10 overflow-hidden">
          {filtered.map((commit) => {
            const isSelected = commit.sha === activeCommit?.sha;
            const proj = projectMap.get(commit.projectId);
            return (
              <button
                key={commit.sha}
                type="button"
                onClick={() => setSelectedSha(commit.sha)}
                className={`w-full text-left px-4 py-3.5 transition-colors ${
                  isSelected
                    ? 'bg-[var(--accent-soft)]'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                    <GitCommitHorizontal className="w-3.5 h-3.5" />
                    {commit.shortSha}
                  </span>
                  <span className="tabular-nums">{commit.date.slice(0, 10)}</span>
                </div>
                <p className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {commit.message}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{proj?.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{commit.author}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{commit.branch}</span>
                  {commit.tag && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[var(--accent)] font-medium">
                        <Tag className="w-3 h-3" />
                        {commit.tag}
                      </span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Commit Detail & Unified Diff */}
        {activeCommit && (
          <div className="rounded-[28px] glass-surface overflow-hidden">
            <div className="p-6 border-b border-slate-200/60 dark:border-white/10 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {projectMap.get(activeCommit.projectId)?.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{activeCommit.branch}</span>
                    {activeCommit.tag && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[var(--accent)]">tag {activeCommit.tag}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{activeCommit.docImpact}</span>
                  </div>
                  <h2 className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100">
                    {activeCommit.message}
                  </h2>
                </div>
                {activeCommit.relatedDocId && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateDoc(activeCommit.relatedDocId!, activeCommit.projectId)
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Inspect updated doc
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                <span>Author: {activeCommit.author}</span>
                <span>Commit: {activeCommit.sha}</span>
                <span>Parent: {activeCommit.parentSha}</span>
                <span>{activeCommit.date}</span>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {activeCommit.filesChanged.map((file) => (
                <div
                  key={file.path}
                  className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
                >
                  <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-800 dark:text-slate-200">{file.path}</span>
                    <span className="tabular-nums">
                      <span className="text-emerald-700 dark:text-emerald-400 mr-2">
                        +{file.additions}
                      </span>
                      <span className="text-red-700 dark:text-red-400">-{file.deletions}</span>
                    </span>
                  </div>
                  <div className="font-mono text-xs overflow-x-auto bg-white dark:bg-[#0b1120]">
                    {file.diff.map((line, i) => (
                      <div
                        key={i}
                        className={`grid grid-cols-[44px_44px_20px_1fr] px-2 py-0.5 leading-5 ${
                          line.type === 'add'
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-200'
                            : line.type === 'remove'
                            ? 'bg-red-50/80 dark:bg-red-950/35 text-red-950 dark:text-red-200'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span className="text-right pr-2 text-slate-400 select-none tabular-nums">
                          {line.oldNum ?? ''}
                        </span>
                        <span className="text-right pr-2 text-slate-400 select-none tabular-nums">
                          {line.newNum ?? ''}
                        </span>
                        <span className="select-none font-semibold">
                          {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                        </span>
                        <span className="whitespace-pre">{line.content}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
