import { useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FolderGit2,
  FolderOpen,
  GitBranch,
  Loader2,
  RefreshCw,
  Settings2,
  Terminal,
  X,
} from 'lucide-react';
import {
  cloneRepository,
  formatBytes,
  isTauriRuntime,
  readMarkdownFile,
  scanMarkdownWorkspace,
  type DocuverseDesktopPreferences,
  type MarkdownFileContent,
  type MarkdownFileEntry,
  type WorkspaceScanResult,
} from '../utils/desktopPreferences';

interface LocalWorkspaceViewProps {
  preferences: DocuverseDesktopPreferences;
  onOpenPreferences: () => void;
}

const HOSTS = [
  { value: 'github.com', label: 'GitHub' },
  { value: 'gitlab.com', label: 'GitLab' },
  { value: 'bitbucket.org', label: 'Bitbucket' },
  { value: 'codeberg.org', label: 'Codeberg' },
];

export function LocalWorkspaceView({
  preferences,
  onOpenPreferences,
}: LocalWorkspaceViewProps) {
  const desktop = isTauriRuntime();
  const [scan, setScan] = useState<WorkspaceScanResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [repoFullName, setRepoFullName] = useState('');
  const [host, setHost] = useState('github.com');
  const [cloning, setCloning] = useState(false);
  const [notice, setNotice] = useState<{
    kind: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [openFile, setOpenFile] = useState<MarkdownFileContent | null>(null);
  const [reading, setReading] = useState<string | null>(null);

  const readFile = async (file: MarkdownFileEntry) => {
    if (!desktop) return;
    if (!scan?.root) {
      setNotice({ kind: 'info', message: 'Scan a workspace first to read files.' });
      return;
    }
    setReading(file.path);
    setNotice(null);
    try {
      const content = await readMarkdownFile(scan.root, file.path);
      setOpenFile(content);
    } catch (error) {
      setNotice({
        kind: 'error',
        message: `Read failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      setReading(null);
    }
  };

  const closeFile = () => {
    setOpenFile(null);
  };

  const renderMarkdown = (markdown: string): React.ReactNode => {
    const raw = marked.parse(markdown, { async: false }) as string;
    return <div className="prose prose-slate dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } }) }} />;
  };

  const runScan = async (root: string, label: string) => {
    if (!desktop) {
      setNotice({
        kind: 'info',
        message: 'Workspace scanning is available in the desktop build.',
      });
      return;
    }
    if (!root.trim()) {
      setNotice({ kind: 'info', message: `Set the ${label} in Preferences first.` });
      onOpenPreferences();
      return;
    }
    setScanning(true);
    setNotice(null);
    try {
      const result = await scanMarkdownWorkspace(root, preferences.scanLimit);
      setScan(result);
      setNotice({
        kind: 'success',
        message: `Found ${result.totalFiles} Markdown ${
          result.totalFiles === 1 ? 'file' : 'files'
        } in ${result.root}${result.truncated ? ` (showing ${result.files.length})` : ''}.`,
      });
    } catch (error) {
      setNotice({
        kind: 'error',
        message: `Scan failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      setScanning(false);
    }
  };

  const handleClone = async () => {
    if (!desktop) {
      setNotice({ kind: 'info', message: 'Native clone is available in the desktop build.' });
      return;
    }
    if (!repoFullName.trim()) {
      setNotice({ kind: 'info', message: 'Enter a repository in owner/name form.' });
      return;
    }
    if (!preferences.cloneDirectory.trim()) {
      setNotice({ kind: 'info', message: 'Set the clone directory in Preferences first.' });
      onOpenPreferences();
      return;
    }
    if (preferences.confirmBeforeClone) {
      const confirmed = window.confirm(
        `Clone ${repoFullName} into ${preferences.cloneDirectory} using ${preferences.cloneProtocol.toUpperCase()}?`,
      );
      if (!confirmed) return;
    }

    setCloning(true);
    setNotice(null);
    try {
      const result = await cloneRepository({
        repoFullName: repoFullName.trim(),
        host,
        destinationRoot: preferences.cloneDirectory,
        protocol: preferences.cloneProtocol,
        branch: preferences.defaultBranch || undefined,
      });
      setNotice({
        kind: 'success',
        message: `Cloned ${repoFullName} to ${result.path} in ${(result.durationMs / 1000).toFixed(1)}s.`,
      });
      setRepoFullName('');
      await runScan(preferences.cloneDirectory, 'clone directory');
    } catch (error) {
      setNotice({
        kind: 'error',
        message: `Clone failed: ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      setCloning(false);
    }
  };

  const copyPath = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      setCopiedPath(path);
      window.setTimeout(() => setCopiedPath((current) => (current === path ? null : current)), 1800);
    } catch {
      setNotice({ kind: 'error', message: 'Clipboard access was denied.' });
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="local-workspace-title">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1
            id="local-workspace-title"
            className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
          >
            Local Documentation Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Scan Markdown roots and clone documentation repositories into a local workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenPreferences}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-2 text-xs font-semibold glass-inset rounded-full text-slate-700 dark:text-slate-200"
        >
          <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
          Preferences
        </button>
      </header>

      {notice && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-2.5 text-xs ${
            notice.kind === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : notice.kind === 'error'
                ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
                : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
          }`}
        >
          {notice.message}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-[24px] glass-surface p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Documentation workspace
            </h2>
          </div>
          <code className="block rounded-xl glass-inset px-3 py-2 text-[11px] font-mono text-slate-800 dark:text-slate-200 break-all">
            {preferences.workspaceDirectory || 'not configured'}
          </code>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void runScan(preferences.workspaceDirectory, 'documentation workspace')}
              disabled={!desktop || scanning}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-50"
            >
              {scanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              Scan workspace
            </button>
            <button
              type="button"
              onClick={onOpenPreferences}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-full glass-inset text-slate-700 dark:text-slate-200"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              Change
            </button>
          </div>
        </article>

        <article className="rounded-[24px] glass-surface p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Documentation clone directory
            </h2>
          </div>
          <code className="block rounded-xl glass-inset px-3 py-2 text-[11px] font-mono text-slate-800 dark:text-slate-200 break-all">
            {preferences.cloneDirectory || 'not configured'}
          </code>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void runScan(preferences.cloneDirectory, 'clone directory')}
              disabled={!desktop || scanning}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              {scanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              Scan clones
            </button>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
              {preferences.defaultBranch} · {preferences.cloneProtocol.toUpperCase()}
            </span>
          </div>
        </article>
      </div>

      <article className="rounded-[24px] glass-surface p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Clone documentation repository
          </h2>
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Repository
            <input
              type="text"
              value={repoFullName}
              onChange={(event) => setRepoFullName(event.target.value)}
              placeholder="owner/repository"
              spellCheck={false}
              className="mt-1 w-full h-10 px-3 font-mono text-xs glass-inset rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </label>
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Host
            <select
              value={host}
              onChange={(event) => setHost(event.target.value)}
              className="mt-1 w-full h-10 px-3 text-xs glass-inset rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              {HOSTS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void handleClone()}
            disabled={!desktop || cloning}
            className="self-end inline-flex items-center justify-center gap-1.5 h-10 px-4 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-50"
          >
            {cloning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FolderGit2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Clone
          </button>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Native clone uses {preferences.preferredCliTool === 'gh' ? 'git for execution' : 'git'} and the configured {preferences.cloneProtocol.toUpperCase()} transport. The repository is cloned into the clone directory.
        </p>
      </article>

      <article className="rounded-[24px] glass-surface overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Markdown inventory
          </h2>
          {scan && (
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {scan.files.length} shown · {scan.totalFiles} total
            </span>
          )}
        </div>
        {!scan ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            {desktop
              ? 'Scan the workspace or clone directory to build a local Markdown inventory.'
              : 'Open the desktop build to scan local Markdown directories.'}
          </div>
        ) : scan.files.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No Markdown files were found under this root.
          </div>
        ) : (
          <ul className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-[460px] overflow-y-auto">
            {scan.files.map((file) => (
              <li key={file.path} className="px-5 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {file.title || file.relativePath}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                    {file.relativePath}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {formatBytes(file.sizeBytes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void readFile(file)}
                    disabled={reading === file.path}
                    aria-label={`Read ${file.relativePath}`}
                    className="p-1.5 rounded-full glass-inset text-slate-600 dark:text-slate-300 disabled:opacity-50"
                  >
                    {reading === file.path ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyPath(file.path)}
                    aria-label={`Copy path for ${file.relativePath}`}
                    className="p-1.5 rounded-full glass-inset text-slate-600 dark:text-slate-300"
                  >
                    {copiedPath === file.path ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </article>

      {openFile && (
        <article className="rounded-[24px] glass-surface overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {openFile.title}
              </h2>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {openFile.relativePath}
              </p>
            </div>
            <button
              type="button"
              onClick={closeFile}
              aria-label="Close document"
              className="p-1.5 rounded-full glass-inset text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="px-5 py-4 max-h-[60vh] overflow-y-auto">
            {reading === openFile.path ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin" aria-hidden="true" />
                <p>Reading document...</p>
              </div>
            ) : (
              <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed">
                {renderMarkdown(openFile.content)}
              </div>
            )}
          </div>
        </article>
      )}

      {!desktop && (
        <p className="inline-flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          The web build keeps the existing server-backed documentation workspace. Local scanning and native clone require the desktop build.
        </p>
      )}
    </section>
  );
}
