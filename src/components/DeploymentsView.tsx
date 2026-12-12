import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { DeploymentRecord, ProjectRepo } from '../types/docs';

interface DeploymentsViewProps {
  projects: ProjectRepo[];
  deployments: DeploymentRecord[];
  onTriggerDeployment: (opts: {
    projectId: string;
    version: string;
    simulateFailure: boolean;
  }) => void;
  onRollback: (projectId: string, targetHealthyId?: string) => void;
}

export function DeploymentsView({
  projects,
  deployments,
  onTriggerDeployment,
  onRollback,
}: DeploymentsViewProps) {
  const [selectedDeployId, setSelectedDeployId] = useState<string | null>(null);
  const [triggerProject, setTriggerProject] = useState(projects[0]?.id ?? 'aether-core');
  const [triggerVersion, setTriggerVersion] = useState('v1.2.2');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const selected =
    (selectedDeployId ? deployments.find((d) => d.id === selectedDeployId) : null) ??
    deployments[0];

  const handleTrigger = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = triggerVersion.trim();
    if (!trimmed) return;
    onTriggerDeployment({
      projectId: triggerProject,
      version: trimmed,
      simulateFailure,
    });
    setSelectedDeployId(null);
    const projName = projectMap.get(triggerProject)?.name ?? triggerProject;
    setStatusNotice(
      simulateFailure
        ? `Deployment for ${projName} ${trimmed} halted at cross-reference gate. Production traffic remained on the previous healthy build.`
        : `Deployment for ${projName} ${trimmed} completed all gates and promoted atomically to production.`
    );
  };

  const handleRollbackAction = (projectId: string, targetId?: string, targetVer?: string) => {
    onRollback(projectId, targetId);
    setSelectedDeployId(null);
    const projName = projectMap.get(projectId)?.name ?? projectId;
    setStatusNotice(
      `Instant rollback executed for ${projName}: atomic symlink restored to verified release ${targetVer ?? 'healthy snapshot'}.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Automated Deployment Pipelines & Rollback Strategy
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Multi-engine CI/CD publishing with cross-reference verification gates, immutable artifact retention, and sub-3-second zero-downtime rollbacks.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>Auto-Rollback Policy: Canary HTTP &lt; 99.9% or Broken Refs &gt; 0</span>
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          className="px-5 py-3.5 rounded-[22px] border border-[var(--accent-border)] bg-[var(--accent-soft)] backdrop-blur-md text-xs font-medium text-slate-900 dark:text-slate-100 flex items-center justify-between gap-4"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs underline opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active Production Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {projects.map((proj) => {
          const activeProd = deployments.find(
            (d) => d.projectId === proj.id && d.status === 'active'
          );
          const hasFailedLatest =
            deployments.find((d) => d.projectId === proj.id)?.status === 'failed';
          const fallbackTarget = deployments.find(
            (d) =>
              d.projectId === proj.id &&
              (d.status === 'healthy' || d.status === 'rolled-back') &&
              d.version !== activeProd?.version
          );

          return (
            <div
              key={proj.id}
              className="p-4 rounded-[22px] glass-surface space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {proj.name}
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {proj.engine}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                  {activeProd?.version ?? proj.latestVersion}
                </span>
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Live
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {activeProd ? `Release ${activeProd.id} · ${activeProd.commitSha}` : 'Nominal'}
              </p>
              {hasFailedLatest && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  Latest RC blocked by gate -- live pointer protected
                </p>
              )}
              {fallbackTarget && (
                <button
                  type="button"
                  onClick={() =>
                    handleRollbackAction(proj.id, fallbackTarget.id, fallbackTarget.version)
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline pt-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Rollback to {fallbackTarget.version}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Trigger Pipeline Form */}
      <form
        onSubmit={handleTrigger}
        className="p-5 rounded-[24px] glass-surface flex flex-wrap items-end gap-4"
      >
        <div className="space-y-1">
          <label
            htmlFor="deploy-repo-select"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Repository
          </label>
          <select
            id="deploy-repo-select"
            value={triggerProject}
            onChange={(e) => setTriggerProject(e.target.value)}
            className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.engine})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="deploy-version-input"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Release Tag / Version
          </label>
          <input
            id="deploy-version-input"
            type="text"
            required
            value={triggerVersion}
            onChange={(e) => setTriggerVersion(e.target.value)}
            placeholder="v1.2.2"
            className="w-36 px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={simulateFailure}
            onChange={(e) => setSimulateFailure(e.target.checked)}
            className="rounded border-slate-300 dark:border-slate-600"
          />
          Simulate broken cross-reference gate failure
        </label>

        <button
          type="submit"
          className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5" />
          Run Deployment Pipeline
        </button>
      </form>

      {/* Pipeline Runs Table + Stage Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-6 items-start">
        <div className="rounded-[24px] glass-surface divide-y divide-slate-200/60 dark:divide-white/10 overflow-hidden">
          {deployments.map((dep) => {
            const proj = projectMap.get(dep.projectId);
            const isSelected = dep.id === selected?.id;
            return (
              <button
                key={dep.id}
                type="button"
                onClick={() => setSelectedDeployId(dep.id)}
                className={`w-full text-left px-4 py-3.5 transition-colors ${
                  isSelected
                    ? 'bg-[var(--accent-soft)]'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {dep.status === 'active' || dep.status === 'healthy' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : dep.status === 'failed' ? (
                      <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {proj?.name} {dep.version}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-medium capitalize ${
                      dep.status === 'active'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : dep.status === 'failed'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {dep.status}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{dep.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>{dep.engine}</span>
                  <span aria-hidden="true">·</span>
                  <span>{dep.commitSha}</span>
                  <span aria-hidden="true">·</span>
                  <span>{dep.durationSec}s</span>
                  <span aria-hidden="true">·</span>
                  <span>{dep.startedAt}</span>
                </div>
                {dep.rollbackFromId && (
                  <p className="mt-1 text-[11px] text-[var(--accent)] font-medium">
                    Atomic rollback restored from snapshot {dep.rollbackFromId}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Pipeline Stage Breakdown */}
        {selected && (
          <div className="rounded-[28px] glass-surface p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/60 dark:border-white/10">
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {selected.id} · {selected.engine} · {selected.environment}
                </p>
                <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                  {projectMap.get(selected.projectId)?.name} {selected.version}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Triggered by {selected.triggeredBy} · {selected.startedAt}
                </p>
              </div>
              {(selected.status === 'failed' || selected.status === 'healthy') && (
                <button
                  type="button"
                  onClick={() =>
                    handleRollbackAction(
                      selected.projectId,
                      selected.status === 'healthy' ? selected.id : undefined,
                      selected.status === 'healthy' ? selected.version : 'last healthy release'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {selected.status === 'healthy' ? 'Restore Snapshot' : 'Rollback to Healthy'}
                </button>
              )}
            </div>

            {selected.failureReason && (
              <div className="p-3.5 rounded-md border border-red-300 dark:border-red-800/70 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200">
                <p className="font-semibold mb-1">Pipeline Gate Failure</p>
                <p>{selected.failureReason}</p>
              </div>
            )}

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Pipeline Stages
              </h3>
              <ol className="space-y-2.5">
                {selected.stages.map((stage, idx) => (
                  <li
                    key={stage.name}
                    className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {idx + 1}. {stage.name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {stage.detail}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`block text-[11px] font-semibold capitalize ${
                          stage.status === 'passed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : stage.status === 'failed'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {stage.status}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {stage.durationSec}s
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
