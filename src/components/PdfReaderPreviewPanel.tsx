import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Highlighter,
  MessageSquarePlus,
  Minus,
  MousePointer2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  User,
} from 'lucide-react';
import type { DocPage, ProjectRepo } from '../types/docs';
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_META,
  PDF_ANNOTATIONS_STORAGE_KEY,
  buildAnnotatedPdfBytes,
  createPdfAnnotation,
  deletePdfAnnotation,
  exportAnnotationsAsMarkdown,
  extractSmartSnippetFromParagraph,
  filterAnnotationsForDoc,
  sanitizePdfFilename,
  segmentTextWithHighlights,
  triggerPdfBlobDownload,
  updatePdfAnnotation,
  type HighlightColor,
  type PdfAnnotation,
  type PdfAnnotationTool,
} from '../utils/pdfAnnotations';

interface PdfReaderPreviewPanelProps {
  projects: ProjectRepo[];
  docPages: DocPage[];
  selectedVersions: Record<string, string>;
  initialDoc?: DocPage | null;
  initialVersion?: string | null;
  onAnnotationsCountChange?: (count: number) => void;
}

interface PendingNoteDraft {
  sectionId: string;
  sectionHeading: string;
  quote: string;
  color: HighlightColor;
  note: string;
}

const REVIEWER_STORAGE_KEY = 'docatlas_pdf_reviewer_name_v1';

function loadStoredAnnotations(): PdfAnnotation[] {
  try {
    const raw = localStorage.getItem(PDF_ANNOTATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PdfAnnotation[]) : [];
  } catch {
    return [];
  }
}

function loadReviewerName(): string {
  try {
    return localStorage.getItem(REVIEWER_STORAGE_KEY) || 'Reviewer';
  } catch {
    return 'Reviewer';
  }
}

export function PdfReaderPreviewPanel({
  projects,
  docPages,
  selectedVersions,
  initialDoc,
  initialVersion,
  onAnnotationsCountChange,
}: PdfReaderPreviewPanelProps) {
  const [selectedDocId, setSelectedDocId] = useState<string>(
    () => initialDoc?.id ?? docPages[0]?.id ?? ''
  );
  const [tool, setTool] = useState<PdfAnnotationTool>('highlight');
  const [activeColor, setActiveColor] = useState<HighlightColor>('amber');
  const [reviewerName, setReviewerName] = useState<string>(loadReviewerName);
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>(loadStoredAnnotations);
  const [showResolved, setShowResolved] = useState<boolean>(true);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  const [pendingNote, setPendingNote] = useState<PendingNoteDraft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>('');
  const [sheetScale, setSheetScale] = useState<number>(100);
  const [copiedNotes, setCopiedNotes] = useState<boolean>(false);
  const [downloadedPdfName, setDownloadedPdfName] = useState<string | null>(null);

  // Sync if parent switches single-page target
  useEffect(() => {
    if (initialDoc?.id) {
      setSelectedDocId(initialDoc.id);
      setPendingNote(null);
      setActiveAnnotationId(null);
    }
  }, [initialDoc?.id]);

  // Persist annotations to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(PDF_ANNOTATIONS_STORAGE_KEY, JSON.stringify(annotations));
    } catch {
      // Ignore storage quota errors
    }
  }, [annotations]);

  useEffect(() => {
    try {
      localStorage.setItem(REVIEWER_STORAGE_KEY, reviewerName);
    } catch {
      // Ignore storage errors
    }
  }, [reviewerName]);

  const activeDoc = useMemo(
    () => docPages.find((d) => d.id === selectedDocId) ?? docPages[0],
    [docPages, selectedDocId]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeDoc?.projectId) ?? projects[0],
    [projects, activeDoc]
  );

  const activeVersion = useMemo(() => {
    if (initialDoc && activeDoc && initialDoc.id === activeDoc.id && initialVersion) {
      return initialVersion;
    }
    if (activeProject) {
      return selectedVersions[activeProject.id] ?? activeProject.latestVersion;
    }
    return Object.keys(activeDoc?.snapshots ?? {})[0] ?? 'latest';
  }, [initialDoc, initialVersion, activeDoc, activeProject, selectedVersions]);

  const snapshot = useMemo(() => {
    if (!activeDoc) return null;
    return activeDoc.snapshots[activeVersion] ?? Object.values(activeDoc.snapshots)[0] ?? null;
  }, [activeDoc, activeVersion]);

  const allDocAnnotations = useMemo(() => {
    if (!activeDoc) return [];
    return filterAnnotationsForDoc(annotations, activeDoc.id, activeVersion, true);
  }, [annotations, activeDoc, activeVersion]);

  const visibleDocAnnotations = useMemo(() => {
    if (!activeDoc) return [];
    return filterAnnotationsForDoc(annotations, activeDoc.id, activeVersion, showResolved);
  }, [annotations, activeDoc, activeVersion, showResolved]);

  useEffect(() => {
    onAnnotationsCountChange?.(allDocAnnotations.length);
  }, [allDocAnnotations.length, onAnnotationsCountChange]);

  const numberLookup = useMemo(() => {
    const map = new Map<string, number>();
    allDocAnnotations.forEach((ann, idx) => map.set(ann.id, idx + 1));
    return map;
  }, [allDocAnnotations]);

  if (!activeDoc || !snapshot) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No documentation snapshot available for PDF preview.
      </div>
    );
  }

  const handleParagraphInteract = (
    sectionId: string,
    sectionHeading: string,
    paragraphText: string
  ) => {
    if (tool === 'select') return;

    const selection = window.getSelection();
    const rawSelected = selection?.toString().replace(/\s+/g, ' ').trim() ?? '';
    const hasMatchingSelection =
      rawSelected.length >= 3 &&
      paragraphText.toLowerCase().includes(rawSelected.toLowerCase());

    const quote = hasMatchingSelection
      ? rawSelected
      : extractSmartSnippetFromParagraph(paragraphText, 128);

    if (!quote) return;

    if (selection && hasMatchingSelection) {
      selection.removeAllRanges();
    }

    if (tool === 'highlight') {
      const created = createPdfAnnotation({
        docId: activeDoc.id,
        version: activeVersion,
        sectionId,
        sectionHeading,
        quote,
        color: activeColor,
        author: reviewerName,
      });
      setAnnotations((prev) => [...prev, created]);
      setActiveAnnotationId(created.id);
      setPendingNote(null);
      return;
    }

    if (tool === 'note') {
      setPendingNote({
        sectionId,
        sectionHeading,
        quote,
        color: activeColor,
        note: '',
      });
    }
  };

  const handleSavePendingNote = () => {
    if (!pendingNote) return;
    const created = createPdfAnnotation({
      docId: activeDoc.id,
      version: activeVersion,
      sectionId: pendingNote.sectionId,
      sectionHeading: pendingNote.sectionHeading,
      quote: pendingNote.quote,
      color: pendingNote.color,
      note: pendingNote.note || 'Reviewed passage -- follow-up required.',
      author: reviewerName,
    });
    setAnnotations((prev) => [...prev, created]);
    setActiveAnnotationId(created.id);
    setPendingNote(null);
  };

  const handleStartEdit = (ann: PdfAnnotation) => {
    setEditingId(ann.id);
    setEditingText(ann.note);
  };

  const handleCommitEdit = (id: string) => {
    setAnnotations((prev) => updatePdfAnnotation(prev, id, { note: editingText }));
    setEditingId(null);
    setEditingText('');
  };

  const handleToggleResolved = (ann: PdfAnnotation) => {
    setAnnotations((prev) =>
      updatePdfAnnotation(prev, ann.id, { resolved: !ann.resolved })
    );
  };

  const handleDeleteAnnotation = (id: string) => {
    setAnnotations((prev) => deletePdfAnnotation(prev, id));
    if (activeAnnotationId === id) setActiveAnnotationId(null);
    if (editingId === id) setEditingId(null);
  };

  const handleExportPdf = () => {
    const pdfBytes = buildAnnotatedPdfBytes(
      activeDoc,
      activeProject,
      activeVersion,
      allDocAnnotations
    );
    const filename = sanitizePdfFilename(
      activeDoc.id,
      activeVersion,
      allDocAnnotations.length > 0
    );
    triggerPdfBlobDownload(pdfBytes, filename);
    setDownloadedPdfName(filename);
    window.setTimeout(() => setDownloadedPdfName(null), 3200);
  };

  const handleCopyNotesMarkdown = async () => {
    const md = exportAnnotationsAsMarkdown(activeDoc.title, activeVersion, allDocAnnotations);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedNotes(true);
      window.setTimeout(() => setCopiedNotes(false), 1800);
    } catch {
      setCopiedNotes(false);
    }
  };

  const renderAnnotatedParagraph = (
    text: string,
    sectionId: string,
    sectionHeading: string,
    paragraphKey: string
  ) => {
    const sectionAnns = visibleDocAnnotations.filter((a) => a.sectionId === sectionId);
    const segments = segmentTextWithHighlights(text, sectionAnns, numberLookup);

    return (
      <p
        key={paragraphKey}
        data-testid={`pdf-section-paragraph-${sectionId}`}
        onMouseUp={() => handleParagraphInteract(sectionId, sectionHeading, text)}
        className={`text-[13.5px] leading-[1.7] text-slate-800 select-text rounded-md transition-colors ${
          tool === 'highlight'
            ? 'cursor-text hover:bg-amber-50/70 px-1.5 -mx-1.5 py-0.5'
            : tool === 'note'
            ? 'cursor-crosshair hover:bg-sky-50/70 px-1.5 -mx-1.5 py-0.5'
            : ''
        }`}
      >
        {segments.map((seg, idx) => {
          if (!seg.annotation) {
            return <span key={idx}>{seg.text}</span>;
          }
          const meta = HIGHLIGHT_COLOR_META[seg.annotation.color];
          const isSelected = activeAnnotationId === seg.annotation.id;
          return (
            <mark
              key={`${seg.annotation.id}-${idx}`}
              data-testid="pdf-highlight-mark"
              data-color={seg.annotation.color}
              data-annotation-id={seg.annotation.id}
              onClick={(e) => {
                e.stopPropagation();
                setActiveAnnotationId(seg.annotation!.id);
              }}
              className={`${meta.markClass} rounded-[3px] px-0.5 py-[1px] cursor-pointer transition-shadow ${
                isSelected ? 'ring-2 ring-slate-900/60' : ''
              } ${seg.annotation.resolved ? 'opacity-55 line-through' : ''}`}
              title={
                seg.annotation.note
                  ? `${seg.annotation.author}: ${seg.annotation.note}`
                  : `Highlighted by ${seg.annotation.author}`
              }
            >
              {seg.text}
              <sup
                className={`ml-0.5 inline-flex items-center justify-center rounded-full px-1 text-[9px] font-bold leading-tight align-super ${meta.badgeClass}`}
              >
                {seg.annotationNumber}
              </sup>
            </mark>
          );
        })}
      </p>
    );
  };

  return (
    <div className="flex flex-col h-[76vh] max-h-[760px] min-h-[500px]">
      {/* Sticky Interactive PDF Annotation Toolbar */}
      <div
        role="toolbar"
        aria-label="PDF annotation toolbar"
        data-testid="pdf-annotation-toolbar"
        className="px-4 py-2.5 border-b border-slate-200/70 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-2.5 shrink-0"
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* Document Selector when browsing multiple docs */}
          {!initialDoc && docPages.length > 1 && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="sr-only">Select document for PDF preview</span>
              <select
                value={activeDoc.id}
                onChange={(e) => {
                  setSelectedDocId(e.target.value);
                  setPendingNote(null);
                  setActiveAnnotationId(null);
                }}
                data-testid="pdf-doc-selector"
                className="px-2.5 py-1.5 text-xs font-medium rounded-full glass-inset text-slate-800 dark:text-slate-100 max-w-[190px] truncate focus:outline-none"
              >
                {docPages.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Mode Segmented Control: Read | Highlight | Inline Note */}
          <div
            role="group"
            aria-label="Annotation tools"
            className="inline-flex items-center p-0.5 rounded-full glass-inset"
          >
            <button
              type="button"
              data-testid="pdf-tool-select"
              aria-pressed={tool === 'select'}
              onClick={() => {
                setTool('select');
                setPendingNote(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                tool === 'select'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              Read
            </button>
            <button
              type="button"
              data-testid="pdf-tool-highlight"
              aria-pressed={tool === 'highlight'}
              onClick={() => {
                setTool('highlight');
                setPendingNote(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                tool === 'highlight'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              Highlight
            </button>
            <button
              type="button"
              data-testid="pdf-tool-note"
              aria-pressed={tool === 'note'}
              onClick={() => setTool('note')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                tool === 'note'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Inline Note
            </button>
          </div>

          {/* Highlight Color Swatches */}
          <div
            role="group"
            aria-label="Highlight color"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-inset"
          >
            {HIGHLIGHT_COLORS.map((c) => {
              const meta = HIGHLIGHT_COLOR_META[c];
              const isSelected = activeColor === c;
              return (
                <button
                  key={c}
                  type="button"
                  data-testid={`pdf-color-${c}`}
                  aria-label={`${meta.label} highlight color`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setActiveColor(c);
                    if (pendingNote) {
                      setPendingNote((prev) => (prev ? { ...prev, color: c } : null));
                    }
                  }}
                  className={`w-4 h-4 rounded-full transition-transform m3-interactive ${
                    isSelected
                      ? 'scale-110 ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: meta.swatchHex }}
                />
              );
            })}
          </div>

          {/* Reviewer Identity */}
          <label className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-inset text-xs text-slate-600 dark:text-slate-300">
            <User className="w-3.5 h-3.5 text-slate-400" />
            <span className="sr-only">Reviewer name</span>
            <input
              type="text"
              data-testid="pdf-reviewer-input"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              placeholder="Reviewer"
              aria-label="Reviewer name"
              className="w-24 bg-transparent text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none"
            />
          </label>
        </div>

        {/* Right Controls: Sheet Zoom + Export Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full glass-inset">
            <button
              type="button"
              data-testid="pdf-sheet-zoom-out"
              aria-label="Zoom out PDF preview"
              disabled={sheetScale <= 85}
              onClick={() => setSheetScale((s) => Math.max(85, s - 15))}
              className="p-1 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 disabled:opacity-35"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 min-w-[36px] text-center">
              {sheetScale}%
            </span>
            <button
              type="button"
              data-testid="pdf-sheet-zoom-in"
              aria-label="Zoom in PDF preview"
              disabled={sheetScale >= 115}
              onClick={() => setSheetScale((s) => Math.min(115, s + 15))}
              className="p-1 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 disabled:opacity-35"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {allDocAnnotations.length > 0 && (
            <button
              type="button"
              data-testid="pdf-copy-notes"
              onClick={handleCopyNotesMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
            >
              {copiedNotes ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedNotes ? 'Notes Copied' : 'Copy Notes'}
            </button>
          )}

          <button
            type="button"
            data-testid="pdf-export-download"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Annotated PDF
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Paginated PDF Paper Sheet + Margin Reviewer Notes Rail */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_320px] overflow-hidden">
        {/* Left: PDF Reader Desk & Paper Sheet */}
        <div className="overflow-y-auto bg-slate-100/85 dark:bg-[#080d19] p-4 sm:p-6">
          {/* Active Tool Guidance Strip */}
          <div className="max-w-[740px] mx-auto mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>
              {tool === 'highlight' &&
                `Highlight mode (${HIGHLIGHT_COLOR_META[activeColor].label}): select any phrase or click a paragraph to highlight.`}
              {tool === 'note' &&
                'Inline Note mode: select text or click any paragraph to attach an inline reviewer note.'}
              {tool === 'select' &&
                'Read mode: inspect the print-ready PDF preview or switch to Highlight / Inline Note.'}
            </span>
            {downloadedPdfName && (
              <span
                data-testid="pdf-export-status"
                className="font-semibold text-emerald-700 dark:text-emerald-400"
              >
                Downloaded {downloadedPdfName}
              </span>
            )}
          </div>

          {/* Crisp White Print-Ready PDF Sheet */}
          <div
            data-testid="pdf-reader-sheet"
            style={{
              maxWidth: `${Math.round((740 * sheetScale) / 100)}px`,
            }}
            className="mx-auto bg-white text-slate-900 rounded-xl shadow-lg ring-1 ring-slate-900/10 px-8 sm:px-11 py-9 space-y-6 transition-all"
          >
            {/* Paper Header */}
            <header className="pb-5 border-b border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                <span>
                  {activeProject?.name ?? activeDoc.projectId} · {activeDoc.category} ·{' '}
                  {activeVersion}
                </span>
                <span className="tabular-nums">
                  Updated {snapshot.updatedAt} · {snapshot.commitSha}
                </span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
                {activeDoc.title}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">{snapshot.summary}</p>
            </header>

            {/* Sections */}
            <div className="space-y-6">
              {snapshot.sections.map((section) => {
                const renderComposerFor = (targetId: string, headingLabel: string) => {
                  if (!pendingNote || pendingNote.sectionId !== targetId) return null;
                  return (
                    <div
                      data-testid="pdf-note-composer"
                      className="my-2 p-3.5 rounded-xl border border-slate-300 bg-slate-50 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-slate-700">
                            New Inline Note · {headingLabel}
                          </p>
                          <p className="mt-0.5 text-xs italic text-slate-600 line-clamp-2">
                            &ldquo;{pendingNote.quote}&rdquo;
                          </p>
                        </div>
                        <span
                          className="w-3 h-3 rounded-full shrink-0 mt-1"
                          style={{
                            backgroundColor:
                              HIGHLIGHT_COLOR_META[pendingNote.color].swatchHex,
                          }}
                        />
                      </div>

                      <label htmlFor="pdf-inline-note-textarea" className="sr-only">
                        Reviewer inline note
                      </label>
                      <textarea
                        id="pdf-inline-note-textarea"
                        data-testid="pdf-note-input"
                        rows={2}
                        autoFocus
                        value={pendingNote.note}
                        onChange={(e) =>
                          setPendingNote((prev) =>
                            prev ? { ...prev, note: e.target.value } : null
                          )
                        }
                        placeholder="Leave an inline review note for this highlighted passage..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingNote(null)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-full"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          data-testid="pdf-save-note"
                          onClick={handleSavePendingNote}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Save Inline Note
                        </button>
                      </div>
                    </div>
                  );
                };

                const renderInlineCalloutsFor = (targetId: string) => {
                  const notes = visibleDocAnnotations.filter(
                    (a) => a.sectionId === targetId && a.note.trim().length > 0
                  );
                  if (notes.length === 0) return null;
                  return (
                    <div className="space-y-1.5 pt-1">
                      {notes.map((ann) => {
                        const meta = HIGHLIGHT_COLOR_META[ann.color];
                        const num = numberLookup.get(ann.id) ?? 1;
                        return (
                          <div
                            key={`inline-${ann.id}`}
                            data-testid="pdf-inline-note-callout"
                            onClick={() => setActiveAnnotationId(ann.id)}
                            className={`cursor-pointer rounded-lg border-l-[3px] px-3 py-2 text-xs bg-slate-50/90 hover:bg-slate-100/90 transition-colors ${
                              ann.resolved ? 'opacity-60' : ''
                            }`}
                            style={{ borderLeftColor: meta.swatchHex }}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
                              <span>
                                #{num} · {ann.author}
                                {ann.resolved ? ' (Resolved)' : ''}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">
                                Inline Note
                              </span>
                            </div>
                            <p className="mt-0.5 text-slate-800 leading-relaxed">{ann.note}</p>
                          </div>
                        );
                      })}
                    </div>
                  );
                };

                return (
                  <section key={section.id} className="space-y-2.5">
                    <h2 className="text-base font-bold tracking-tight text-slate-900">
                      {section.heading}
                    </h2>

                    {renderAnnotatedParagraph(
                      section.body,
                      section.id,
                      section.heading,
                      `${section.id}-body`
                    )}

                    {renderComposerFor(section.id, section.heading)}
                    {renderInlineCalloutsFor(section.id)}

                    {section.subsections && section.subsections.length > 0 && (
                      <div className="pl-3.5 border-l border-slate-200 space-y-3 pt-1">
                        {section.subsections.map((sub) => {
                          const subTargetId = `${section.id}::${sub.id}`;
                          const subHeadingLabel = `${section.heading} / ${sub.heading}`;
                          return (
                            <div key={sub.id} className="space-y-1.5">
                              <h3 className="text-[13.5px] font-semibold text-slate-800">
                                {sub.heading}
                              </h3>
                              {renderAnnotatedParagraph(
                                sub.body,
                                subTargetId,
                                subHeadingLabel,
                                `${section.id}-${sub.id}`
                              )}
                              {renderComposerFor(subTargetId, subHeadingLabel)}
                              {renderInlineCalloutsFor(subTargetId)}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {section.admonition && (
                      <div className="rounded-lg border-l-[3px] border-blue-600 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                        <p className="font-semibold text-slate-900">{section.admonition.title}</p>
                        <p className="mt-0.5 leading-relaxed">{section.admonition.body}</p>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>

            {/* Paper Footer */}
            <footer className="pt-5 border-t border-slate-200 flex items-center justify-between text-[10.5px] font-mono text-slate-400">
              <span>
                DocAtlas PDF Preview · {activeDoc.title} ({activeVersion})
              </span>
              <span className="tabular-nums">
                {allDocAnnotations.length} annotation{allDocAnnotations.length === 1 ? '' : 's'}
              </span>
            </footer>
          </div>
        </div>

        {/* Right: Reviewer Annotations & Inline Notes Sidebar */}
        <aside
          aria-label="Reviewer highlights and inline notes"
          data-testid="pdf-notes-sidebar"
          className="border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-white/10 bg-white/75 dark:bg-slate-950/60 flex flex-col min-h-0"
        >
          <div className="px-4 py-3 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div>
              <h3 className="text-xs font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                Highlights & Notes{' '}
                <span
                  data-testid="pdf-annotation-count"
                  className="font-mono tabular-nums text-[var(--accent)]"
                >
                  ({allDocAnnotations.length})
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Embedded into exported PDF
              </p>
            </div>
            <button
              type="button"
              data-testid="pdf-toggle-resolved"
              onClick={() => setShowResolved((v) => !v)}
              className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[var(--accent)] whitespace-nowrap"
            >
              {showResolved ? 'Hide Resolved' : 'Show All'}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {visibleDocAnnotations.length === 0 ? (
              <div className="p-4 rounded-2xl glass-inset text-center space-y-1.5">
                <Highlighter className="w-5 h-5 mx-auto text-slate-400" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  No annotations on this page yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Choose Highlight or Inline Note above, then drag across any text or click a
                  paragraph on the PDF preview sheet.
                </p>
              </div>
            ) : (
              visibleDocAnnotations.map((ann) => {
                const meta = HIGHLIGHT_COLOR_META[ann.color];
                const num = numberLookup.get(ann.id) ?? 1;
                const isSelected = activeAnnotationId === ann.id;
                const isEditing = editingId === ann.id;

                return (
                  <article
                    key={ann.id}
                    data-testid="pdf-annotation-card"
                    data-resolved={ann.resolved ? 'true' : 'false'}
                    onClick={() => setActiveAnnotationId(ann.id)}
                    className={`p-3 rounded-2xl border transition-colors space-y-2 ${
                      isSelected
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]/50 dark:bg-white/[0.06]'
                        : 'border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-white/[0.03]'
                    } ${ann.resolved ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold shrink-0 ${meta.badgeClass}`}
                        >
                          {num}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                            {ann.author}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {ann.sectionHeading}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          data-testid="pdf-edit-annotation"
                          aria-label="Edit inline note"
                          title="Edit note"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartEdit(ann);
                          }}
                          className="p-1 rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-testid="pdf-resolve-annotation"
                          aria-label={ann.resolved ? 'Reopen annotation' : 'Resolve annotation'}
                          title={ann.resolved ? 'Reopen' : 'Mark resolved'}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleResolved(ann);
                          }}
                          className={`p-1 rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 ${
                            ann.resolved
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 hover:text-emerald-600'
                          }`}
                        >
                          {ann.resolved ? (
                            <RotateCcw className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          data-testid="pdf-delete-annotation"
                          aria-label="Delete annotation"
                          title="Delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAnnotation(ann.id);
                          }}
                          className="p-1 rounded-full text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-900/5 dark:hover:bg-white/10"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <blockquote
                      className="text-[11px] italic text-slate-600 dark:text-slate-300 pl-2.5 border-l-2 line-clamp-3"
                      style={{ borderLeftColor: meta.swatchHex }}
                    >
                      &ldquo;{ann.quote}&rdquo;
                    </blockquote>

                    {isEditing ? (
                      <div
                        className="space-y-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <textarea
                          rows={2}
                          data-testid="pdf-edit-note-input"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          placeholder="Add or edit inline note..."
                          className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            data-testid="pdf-commit-edit-note"
                            onClick={() => handleCommitEdit(ann.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : ann.note ? (
                      <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                        {ann.note}
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartEdit(ann);
                        }}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                      >
                        + Add inline note
                      </button>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
