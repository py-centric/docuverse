import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, Moon, Sun, X } from 'lucide-react';
import type {
  AccentTheme,
  DocLayoutType,
  DocPage,
  FontScale,
  ProjectRepo,
  ReadingMeasure,
  ThemePreferences,
} from '../types/docs';
import { exportBundleToMarkdown, exportDocToMarkdown } from '../utils/docUtils';
import { PdfReaderPreviewPanel } from './PdfReaderPreviewPanel';

export type ExportModalMode = 'markdown' | 'pdf';

interface MarkdownExportModalProps {
  open: boolean;
  onClose: () => void;
  projects: ProjectRepo[];
  docPages: DocPage[];
  selectedVersions: Record<string, string>;
  singlePageTarget?: { page: DocPage; version: string } | null;
  initialMode?: ExportModalMode;
}

export function MarkdownExportModal({
  open,
  onClose,
  projects,
  docPages,
  selectedVersions,
  singlePageTarget,
  initialMode = 'markdown',
}: MarkdownExportModalProps) {
  const [mode, setMode] = useState<ExportModalMode>(initialMode);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => projects.map((p) => p.id));
  const [copied, setCopied] = useState(false);
  const [downloadedName, setDownloadedName] = useState<string | null>(null);
  const [pdfAnnotationCount, setPdfAnnotationCount] = useState(0);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const isSingle = Boolean(singlePageTarget);

  const markdownContent = useMemo(() => {
    if (singlePageTarget) {
      const proj =
        projects.find((p) => p.id === singlePageTarget.page.projectId) ?? projects[0];
      return exportDocToMarkdown(singlePageTarget.page, proj, singlePageTarget.version);
    }
    const chosen = projects.filter((p) => selectedIds.includes(p.id));
    return exportBundleToMarkdown(chosen, docPages, selectedVersions);
  }, [singlePageTarget, projects, selectedIds, docPages, selectedVersions]);

  if (!open) return null;

  const toggleProject = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filename = singlePageTarget
    ? `${singlePageTarget.page.id}-${singlePageTarget.version}.md`
    : `docatlas-offline-bundle-${new Date().toISOString().slice(0, 10)}.md`;

  const handleDownload = () => {
    const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setDownloadedName(filename);
    setTimeout(() => setDownloadedName(null), 2600);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdownContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'pdf'
          ? 'PDF reader preview and annotation workspace'
          : 'Export offline Markdown documentation'
      }
      data-testid="documentation-export-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          mode === 'pdf' ? 'max-w-6xl' : 'max-w-3xl'
        } rounded-[28px] glass-modal overflow-hidden transition-[max-width] duration-200`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Unified Header with Format Switcher */}
        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {mode === 'pdf'
                ? isSingle
                  ? `PDF Reader & Annotations (${singlePageTarget?.version})`
                  : 'PDF Reader Preview & Annotation Studio'
                : isSingle
                ? `Export Page Markdown (${singlePageTarget?.version})`
                : 'Offline Documentation Export'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {mode === 'pdf'
                ? 'Highlight passages, pin inline reviewer notes, and export an annotated multi-page PDF.'
                : 'Includes YAML frontmatter, Mermaid fenced diagrams, Sphinx/Cargo signatures, and resolved cross-references.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="tablist"
              aria-label="Export preview format"
              className="inline-flex items-center p-0.5 rounded-full glass-inset"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'markdown'}
                data-testid="export-tab-markdown"
                onClick={() => setMode('markdown')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                  mode === 'markdown'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                Markdown (.md)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'pdf'}
                data-testid="export-tab-pdf"
                onClick={() => setMode('pdf')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                  mode === 'pdf'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                PDF Reader & Annotate
                {pdfAnnotationCount > 0 && (
                  <span className="font-mono text-[10px] tabular-nums opacity-90">
                    ({pdfAnnotationCount})
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close export modal"
              data-testid="close-export-modal"
              className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {mode === 'pdf' ? (
          <PdfReaderPreviewPanel
            projects={projects}
            docPages={docPages}
            selectedVersions={selectedVersions}
            initialDoc={singlePageTarget?.page ?? null}
            initialVersion={singlePageTarget?.version ?? null}
            onAnnotationsCountChange={setPdfAnnotationCount}
          />
        ) : (
          <>
            <div className="p-5 space-y-4">
              {!isSingle && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Select repositories to bundle for offline access:
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {projects.map((p) => (
                      <label
                        key={p.id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleProject(p.id)}
                        />
                        <span>{p.name}</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          ({selectedVersions[p.id] ?? p.latestVersion})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  <span className="font-mono">{filename}</span>
                  <span className="font-mono tabular-nums">
                    {markdownContent.split('\n').length} lines ·{' '}
                    {(new Blob([markdownContent]).size / 1024).toFixed(1)} KB
                  </span>
                </div>
                <pre className="h-72 overflow-auto p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  <code>{markdownContent}</code>
                </pre>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200/60 dark:border-white/10 bg-slate-50/40 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                {downloadedName ? `Downloaded ${downloadedName}` : ''}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied Markdown' : 'Copy Markdown'}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!isSingle && selectedIds.length === 0}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-40 shadow-sm m3-interactive"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .md
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface ThemeModalProps {
  open: boolean;
  onClose: () => void;
  prefs: ThemePreferences;
  onChange: (next: ThemePreferences) => void;
}

const ACCENT_OPTIONS: { id: AccentTheme; label: string; swatch: string }[] = [
  { id: 'cobalt', label: 'Cobalt Slate', swatch: '#1d4ed8' },
  { id: 'emerald', label: 'Forest Ink', swatch: '#047857' },
  { id: 'amber', label: 'Amber Editorial', swatch: '#b45309' },
  { id: 'contrast', label: 'High Contrast', swatch: '#0f172a' },
];

export function ThemeCustomizerModal({ open, onClose, prefs, onChange }: ThemeModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Theme and accessibility settings"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[28px] glass-modal overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              Theme & Accessibility
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize color mode, accent palette, and reading typography across docs and Mermaid diagrams.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme customizer"
            className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Light / Dark Mode */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Color Mode
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onChange({ ...prefs, mode: 'light' })}
                className={`flex items-center justify-center gap-2 py-2.5 px-3.5 text-xs font-semibold rounded-full border m3-interactive ${
                  prefs.mode === 'light'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-slate-200/70 dark:border-white/10 glass-inset text-slate-700 dark:text-slate-300'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Light Mode
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...prefs, mode: 'dark' })}
                className={`flex items-center justify-center gap-2 py-2.5 px-3.5 text-xs font-semibold rounded-full border m3-interactive ${
                  prefs.mode === 'dark'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-slate-200/70 dark:border-white/10 glass-inset text-slate-700 dark:text-slate-300'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Dark Mode
              </button>
            </div>
          </div>

          {/* Custom Accent Theme */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Custom Theme Palette
            </span>
            <div className="grid grid-cols-2 gap-2">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...prefs, accent: opt.id })}
                  className={`flex items-center gap-2.5 py-2 px-3 text-xs font-medium rounded-md border transition-colors ${
                    prefs.accent === opt.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 border border-black/15"
                    style={{ backgroundColor: opt.swatch }}
                    aria-hidden="true"
                  />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Typography Scale */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Documentation Text Size
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'compact', label: 'Compact (14px)' },
                  { id: 'standard', label: 'Standard (15px)' },
                  { id: 'large', label: 'Large (17px)' },
                ] as { id: FontScale; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChange({ ...prefs, fontScale: item.id })}
                  className={`py-2 px-2 text-xs font-medium rounded-md border transition-colors ${
                    prefs.fontScale === item.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Layout Type */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Documentation Layout
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'standard', label: 'Standard' },
                  { id: 'split', label: 'Split Code' },
                  { id: 'focused', label: 'Focused' },
                ] as { id: DocLayoutType; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChange({ ...prefs, layout: item.id })}
                  className={`py-2 px-2 text-xs font-medium rounded-md border transition-colors ${
                    prefs.layout === item.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reading Width */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Reading Measure
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'standard', label: 'Focused (76ch)' },
                  { id: 'wide', label: 'Wide (100%)' },
                ] as { id: ReadingMeasure; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChange({ ...prefs, measure: item.id })}
                  className={`py-2 px-3 text-xs font-medium rounded-md border transition-colors ${
                    prefs.measure === item.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
