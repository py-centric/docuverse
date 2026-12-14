import { useEffect, useState, type FormEvent } from 'react';
import {
  Cloud,
  FolderGit2,
  FolderOpen,
  GitBranch,
  RotateCcw,
  Save,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import {
  chooseDirectory,
  createDefaultPreferences,
  DEFAULT_CLONE_DIRECTORY,
  DEFAULT_WORKSPACE_DIRECTORY,
  isTauriRuntime,
  sanitizePreferences,
  type CloneProtocolPreference,
  type DocuverseDesktopPreferences,
  type PreferredCliTool,
} from '../utils/desktopPreferences';

interface PreferencesModalProps {
  isOpen: boolean;
  preferences: DocuverseDesktopPreferences;
  onSave: (preferences: DocuverseDesktopPreferences) => void;
  onClose: () => void;
}

export function PreferencesModal({
  isOpen,
  preferences,
  onSave,
  onClose,
}: PreferencesModalProps) {
  const [draft, setDraft] = useState<DocuverseDesktopPreferences>(preferences);
  const [pathError, setPathError] = useState<string | null>(null);
  const desktop = isTauriRuntime();

  useEffect(() => {
    if (!isOpen) return;
    setDraft(preferences);
    setPathError(null);
  }, [isOpen, preferences]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const update = <K extends keyof DocuverseDesktopPreferences>(
    key: K,
    value: DocuverseDesktopPreferences[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const browse = async (key: 'workspaceDirectory' | 'cloneDirectory', title: string) => {
    setPathError(null);
    try {
      const selected = await chooseDirectory(title, draft[key]);
      if (selected) update(key, selected);
    } catch {
      setPathError('The folder picker is unavailable. Enter an absolute path instead.');
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const workspaceDirectory = draft.workspaceDirectory.trim();
    const cloneDirectory = draft.cloneDirectory.trim();
    if (!workspaceDirectory || !cloneDirectory) {
      setPathError('Both the documentation workspace and clone directory are required.');
      return;
    }
    if (
      (!workspaceDirectory.startsWith('/') && !workspaceDirectory.startsWith('~')) ||
      (!cloneDirectory.startsWith('/') && !cloneDirectory.startsWith('~'))
    ) {
      setPathError('Use absolute paths or paths beginning with ~.');
      return;
    }
    onSave(sanitizePreferences({ ...draft, workspaceDirectory, cloneDirectory }, desktop));
    onClose();
  };

  const handleReset = () => {
    setDraft(createDefaultPreferences(desktop));
    setPathError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="docuverse-preferences-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/45 dark:bg-black/65 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-2xl max-h-[90vh] rounded-[24px] border border-white/70 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-[#0b1120]/95 flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2
              id="docuverse-preferences-title"
              className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              Desktop Preferences
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Local documentation roots, clone behavior, and offline controls.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <section className="space-y-3" aria-labelledby="workspace-dir-heading">
            <div className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h3
                id="workspace-dir-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Documentation workspace
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              The local Markdown root scanned by the workspace view. Nested project folders are supported.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={draft.workspaceDirectory}
                onChange={(event) => update('workspaceDirectory', event.target.value)}
                placeholder={DEFAULT_WORKSPACE_DIRECTORY}
                spellCheck={false}
                className="flex-1 h-10 px-3 font-mono text-xs glass-inset rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => void browse('workspaceDirectory', 'Choose the documentation workspace')}
                disabled={!desktop}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 text-xs font-medium glass-inset text-slate-700 dark:text-slate-200 disabled:opacity-50 rounded-xl whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                Browse
              </button>
            </div>
          </section>

          <section className="space-y-3" aria-labelledby="clone-dir-heading">
            <div className="flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h3
                id="clone-dir-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Documentation clone directory
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Native documentation repository clones are created here. Each repository gets its own subdirectory.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={draft.cloneDirectory}
                onChange={(event) => update('cloneDirectory', event.target.value)}
                placeholder={DEFAULT_CLONE_DIRECTORY}
                spellCheck={false}
                className="flex-1 h-10 px-3 font-mono text-xs glass-inset rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => void browse('cloneDirectory', 'Choose the documentation clone directory')}
                disabled={!desktop}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 text-xs font-medium glass-inset text-slate-700 dark:text-slate-200 disabled:opacity-50 rounded-xl whitespace-nowrap"
              >
                <FolderGit2 className="w-3.5 h-3.5" aria-hidden="true" />
                Browse
              </button>
            </div>
            {!desktop && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Folder picking and native clone are available in the desktop build. The web build keeps these as preferences only.
              </p>
            )}
            {pathError && (
              <p role="alert" className="text-[11px] text-red-700 dark:text-red-400">
                {pathError}
              </p>
            )}
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-labelledby="git-defaults-heading">
            <div className="sm:col-span-2 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h3
                id="git-defaults-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Git defaults
              </h3>
            </div>

            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Clone protocol
              </span>
              <select
                value={draft.cloneProtocol}
                onChange={(event) =>
                  update('cloneProtocol', event.target.value as CloneProtocolPreference)
                }
                className="w-full h-10 px-3 text-sm glass-inset rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <option value="https">HTTPS</option>
                <option value="ssh">SSH</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Preferred command tool
              </span>
              <select
                value={draft.preferredCliTool}
                onChange={(event) =>
                  update('preferredCliTool', event.target.value as PreferredCliTool)
                }
                className="w-full h-10 px-3 text-sm glass-inset rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                <option value="git">git</option>
                <option value="gh">gh (GitHub CLI)</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Default branch
              </span>
              <input
                type="text"
                value={draft.defaultBranch}
                onChange={(event) => update('defaultBranch', event.target.value)}
                placeholder="main"
                spellCheck={false}
                className="w-full h-10 px-3 font-mono text-xs glass-inset rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Maximum files per scan
              </span>
              <input
                type="number"
                min={50}
                max={2000}
                step={50}
                value={draft.scanLimit}
                onChange={(event) => update('scanLimit', Number(event.target.value))}
                className="w-full h-10 px-3 font-mono text-xs glass-inset rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </label>
          </section>

          <section className="space-y-3" aria-labelledby="safety-heading">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <h3
                id="safety-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Safety and network
              </h3>
            </div>

            <label className="flex items-start gap-3 p-3 glass-inset rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={draft.confirmBeforeClone}
                onChange={(event) => update('confirmBeforeClone', event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[var(--accent)] focus:ring-[var(--accent)]"
              />
              <span>
                <span className="block text-xs font-medium text-slate-900 dark:text-slate-100">
                  Confirm before every native clone
                </span>
                <span className="block text-[11px] text-slate-600 dark:text-slate-400">
                  Shows the repository, target directory, and protocol before Git runs.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 p-3 glass-inset rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={draft.offlineMode}
                onChange={(event) => {
                  const offlineMode = event.target.checked;
                  setDraft((current) => ({
                    ...current,
                    offlineMode,
                    cloudEnrichment: offlineMode ? false : current.cloudEnrichment,
                  }));
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[var(--accent)] focus:ring-[var(--accent)]"
              />
              <span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                  <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Offline mode
                </span>
                <span className="block text-[11px] text-slate-600 dark:text-slate-400">
                  Keeps the generated documentation, diagrams, search, and local workspace available without the Express server.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 p-3 glass-inset rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={draft.cloudEnrichment}
                disabled={draft.offlineMode}
                onChange={(event) => update('cloudEnrichment', event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[var(--accent)] focus:ring-[var(--accent)] disabled:opacity-50"
              />
              <span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                  <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                  Optional server enrichment
                </span>
                <span className="block text-[11px] text-slate-600 dark:text-slate-400">
                  Allows live PostgreSQL content, admin uploads, and tenant features when a Docuverse server is reachable. Zero telemetry.
                </span>
              </span>
            </label>
          </section>
        </div>

        <div className="px-6 py-4 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-full"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset defaults
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium glass-inset text-slate-700 dark:text-slate-200 rounded-full"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              Save preferences
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
