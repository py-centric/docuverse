import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ProjectRepo } from '../types/docs';

interface AdminDocSummary {
  id: string;
  title: string;
  projectId: string;
  path: string;
  category: string;
  tags: string[];
}

interface AdminContentManagerProps {
  onChanged: () => void;
}

export function AdminContentManager({ onChanged }: AdminContentManagerProps) {
  const [projects, setProjects] = useState<ProjectRepo[]>([]);
  const [docs, setDocs] = useState<AdminDocSummary[]>([]);
  const [projectId, setProjectId] = useState('');
  const [token, setToken] = useState('');
  const [pasteMarkdown, setPasteMarkdown] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/content');
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setProjects([]);
        setDocs([]);
        setError('Admin content sync requires the Docuverse API server (unavailable in static preview).');
        return;
      }
      const payload = (await response.json()) as {
        projects?: ProjectRepo[];
        docs?: AdminDocSummary[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error || `Content request failed with HTTP ${response.status}.`);
      }
      const nextProjects = Array.isArray(payload.projects) ? payload.projects : [];
      setProjects(nextProjects);
      setDocs(Array.isArray(payload.docs) ? payload.docs : []);
      setProjectId((current) => current || nextProjects[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load content.');
    } finally {
      setIsBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const upload = useCallback(
    async (filename: string, markdown: string) => {
      const response = await fetch('/api/admin/content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token.trim() ? { 'X-Admin-Token': token.trim() } : {}),
        },
        body: JSON.stringify({ projectId, filename, markdown }),
      });
      const payload = (await response.json()) as { ok?: boolean; path?: string; error?: string };
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || `Upload failed with HTTP ${response.status}.`);
      }
      return payload.path ?? filename;
    },
    [projectId, token]
  );

  const handleFiles = useCallback(
    async (files: FileList) => {
      if (!projectId) {
        setError('Choose a project before uploading.');
        return;
      }
      setIsBusy(true);
      setError(null);
      setStatus(null);
      let count = 0;
      try {
        for (const file of Array.from(files)) {
          const markdown = await file.text();
          await upload(file.name, markdown);
          count += 1;
        }
        setStatus(`Uploaded ${count} document${count === 1 ? '' : 's'}.`);
        await load();
        onChanged();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed.');
      } finally {
        setIsBusy(false);
      }
    },
    [load, onChanged, projectId, upload]
  );

  const handlePasteUpload = useCallback(async () => {
    if (!pasteMarkdown.trim()) {
      setError('Paste Markdown before uploading.');
      return;
    }
    setIsBusy(true);
    setError(null);
    setStatus(null);
    try {
      const firstHeading = pasteMarkdown.match(/^#\s+(.+)$/m)?.[1]?.trim();
      const filename = `${(firstHeading ?? 'pasted-document')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60)}.md`;
      await upload(filename, pasteMarkdown);
      setPasteMarkdown('');
      setStatus(`Uploaded ${filename}.`);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setIsBusy(false);
    }
  }, [load, onChanged, pasteMarkdown, upload]);

  const handleDelete = useCallback(
    async (doc: AdminDocSummary) => {
      if (!window.confirm(`Delete "${doc.title}"?`)) return;
      setIsBusy(true);
      setError(null);
      setStatus(null);
      try {
        const params = new URLSearchParams({ projectId: doc.projectId, id: doc.id });
        const response = await fetch(`/api/admin/content?${params.toString()}`, {
          method: 'DELETE',
          headers: token.trim() ? { 'X-Admin-Token': token.trim() } : {},
        });
        if (!response.ok) {
          const payload = (await response.json()) as { error?: string };
          throw new Error(payload.error || `Delete failed with HTTP ${response.status}.`);
        }
        setStatus(`Deleted ${doc.path}.`);
        await load();
        onChanged();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Delete failed.');
      } finally {
        setIsBusy(false);
      }
    },
    [load, onChanged, token]
  );

  return (
    <section className="space-y-6" aria-labelledby="admin-title">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 id="admin-title" className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Content Administration
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Upload Markdown with optional YAML frontmatter. Source files live under
            <code className="font-mono text-xs mx-1">content/projects/&lt;project&gt;/</code>
            and are served by the runtime API.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Admin token"
            aria-label="Admin token"
            className="px-3 py-2 text-xs rounded-xl glass-inset text-slate-800 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => void load()}
            disabled={isBusy}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl glass-inset disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </header>

      {status && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-300/70 bg-emerald-50/80 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4" />
          {status}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-300/70 bg-red-50/80 px-4 py-2.5 text-xs text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
        >
          <AlertTriangle className="w-4 h-4" />
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-[24px] glass-surface p-5 space-y-4">
          <h2 className="text-sm font-bold inline-flex items-center gap-2">
            <Upload className="w-4 h-4" />
            Upload Markdown
          </h2>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Target project
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-xs rounded-xl glass-inset text-slate-800 dark:text-slate-100"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Files
            <input
              type="file"
              accept=".md,.markdown,text/markdown"
              multiple
              disabled={isBusy}
              onChange={(e) => {
                if (e.target.files) void handleFiles(e.target.files);
                e.target.value = '';
              }}
              className="mt-1 block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-[var(--accent)] file:text-[var(--accent-contrast)] file:text-xs file:font-semibold"
            />
          </label>

          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Or paste Markdown
            <textarea
              value={pasteMarkdown}
              onChange={(e) => setPasteMarkdown(e.target.value)}
              rows={8}
              placeholder="# Title&#10;&#10;Body"
              className="mt-1 w-full px-3 py-2 text-xs font-mono rounded-xl glass-inset text-slate-800 dark:text-slate-100"
            />
          </label>
          <button
            type="button"
            onClick={() => void handlePasteUpload()}
            disabled={isBusy}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-60"
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Upload pasted Markdown
          </button>

          <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
            <p className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Production requires <code className="font-mono">ADMIN_TOKEN</code> and an access gate.
            </p>
            <p>Frontmatter is optional. The server derives a title from the first H1.</p>
          </div>
        </div>

        <div className="rounded-[24px] glass-surface p-5">
          <h2 className="text-sm font-bold inline-flex items-center gap-2 mb-3">
            <FileText className="w-4 h-4" />
            Current documents ({docs.length})
          </h2>
          <ul className="divide-y divide-slate-200/60 dark:divide-white/10 max-h-[520px] overflow-y-auto">
            {docs.map((doc) => (
              <li key={doc.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {doc.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    {doc.path}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(doc)}
                  disabled={isBusy}
                  aria-label={`Delete ${doc.title}`}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
            {docs.length === 0 && (
              <li className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No documents found.
              </li>
            )}
          </ul>
        </div>
      </div>
    </section>
  );
}