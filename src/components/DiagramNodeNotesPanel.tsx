import { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Code,
  Edit3,
  Eye,
  Heading3,
  List,
  Pin,
  PinOff,
  Plus,
  Square,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  STICKY_NOTE_COLORS,
  STICKY_NOTE_COLOR_META,
  parseSimpleMarkdown,
  type DiagramNodeNote,
  type DiagramNoteSurface,
  type InlineMarkdownSpan,
  type StickyNoteColor,
  type UpsertDiagramNodeNoteInput,
} from '../utils/diagramNodeNotes';

function InlineMarkdownSpans({ spans }: { spans: InlineMarkdownSpan[] }) {
  return (
    <>
      {spans.map((span, idx) => {
        switch (span.type) {
          case 'bold':
            return (
              <strong key={idx} className="font-semibold">
                {span.text}
              </strong>
            );
          case 'italic':
            return (
              <em key={idx} className="italic">
                {span.text}
              </em>
            );
          case 'code':
            return (
              <code
                key={idx}
                className="px-1 py-0.5 rounded bg-slate-900/10 dark:bg-white/15 font-mono text-[10.5px]"
              >
                {span.text}
              </code>
            );
          case 'link':
            return (
              <a
                key={idx}
                href={span.href}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-current/60 hover:opacity-80 font-medium"
              >
                {span.label}
              </a>
            );
          default:
            return <span key={idx}>{span.text}</span>;
        }
      })}
    </>
  );
}

export function SimpleMarkdownView({
  markdown,
  compact = false,
}: {
  markdown: string;
  compact?: boolean;
}) {
  const blocks = parseSimpleMarkdown(markdown);
  const textSize = compact ? 'text-[10px] leading-[1.32]' : 'text-xs leading-relaxed';

  return (
    <div className={`${compact ? 'space-y-0.5' : 'space-y-1.5'} ${textSize}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <p
              key={idx}
              className={`font-bold tracking-tight ${
                compact
                  ? 'text-[11px]'
                  : block.level === 1
                  ? 'text-sm'
                  : block.level === 2
                  ? 'text-[13px]'
                  : 'text-xs'
              }`}
            >
              <InlineMarkdownSpans spans={block.spans} />
            </p>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="pl-2 border-l-2 border-current/35 italic opacity-90"
            >
              <InlineMarkdownSpans spans={block.spans} />
            </blockquote>
          );
        }

        if (block.type === 'code') {
          return (
            <pre
              key={idx}
              className="p-1.5 rounded-lg bg-slate-900/10 dark:bg-black/35 font-mono text-[10px] overflow-x-auto whitespace-pre-wrap"
            >
              <code>{block.content}</code>
            </pre>
          );
        }

        if (block.type === 'list') {
          const visibleItems = compact ? block.items.slice(0, 3) : block.items;
          if (block.ordered) {
            return (
              <ol key={idx} className="list-decimal list-inside space-y-0.5">
                {visibleItems.map((item, itemIdx) => (
                  <li key={itemIdx}>
                    <InlineMarkdownSpans spans={item.spans} />
                  </li>
                ))}
              </ol>
            );
          }
          return (
            <ul key={idx} className="space-y-0.5">
              {visibleItems.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-1.5">
                  {item.checked === true ? (
                    <CheckSquare className="w-3 h-3 mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                  ) : item.checked === false ? (
                    <Square className="w-3 h-3 mt-0.5 shrink-0 opacity-65" />
                  ) : (
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current/60 shrink-0" />
                  )}
                  <span
                    className={
                      item.checked === true ? 'line-through decoration-current/45 opacity-80' : ''
                    }
                  >
                    <InlineMarkdownSpans spans={item.spans} />
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} className={compact ? 'line-clamp-2' : undefined}>
            <InlineMarkdownSpans spans={block.spans} />
          </p>
        );
      })}
    </div>
  );
}

interface DiagramNodeNotesPanelProps {
  surface: DiagramNoteSurface;
  diagramId: string;
  nodeId: string;
  nodeLabel: string;
  notes: DiagramNodeNote[];
  showPinControl?: boolean;
  onSaveNote: (input: UpsertDiagramNodeNoteInput) => void;
  onDeleteNote: (noteId: string) => void;
  onTogglePin?: (noteId: string) => void;
}

export function DiagramNodeNotesPanel({
  surface,
  diagramId,
  nodeId,
  nodeLabel,
  notes,
  showPinControl = false,
  onSaveNote,
  onDeleteNote,
  onTogglePin,
}: DiagramNodeNotesPanelProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [markdown, setMarkdown] = useState('');
  const [color, setColor] = useState<StickyNoteColor>('amber');
  const [pinnedOnCanvas, setPinnedOnCanvas] = useState(true);
  const [previewMode, setPreviewMode] = useState<'write' | 'preview'>('write');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Reset open draft whenever selected node or diagram changes
  useEffect(() => {
    setComposerOpen(false);
    setEditingNoteId(null);
    setTitle('');
    setMarkdown('');
    setColor('amber');
    setPinnedOnCanvas(true);
    setPreviewMode('write');
  }, [surface, diagramId, nodeId]);

  const startNewNote = () => {
    setEditingNoteId(null);
    setTitle('');
    setMarkdown('');
    setColor('amber');
    setPinnedOnCanvas(true);
    setPreviewMode('write');
    setComposerOpen(true);
  };

  const startEditNote = (note: DiagramNodeNote) => {
    setEditingNoteId(note.id);
    setTitle(note.title);
    setMarkdown(note.markdown);
    setColor(note.color);
    setPinnedOnCanvas(note.pinnedOnCanvas);
    setPreviewMode('write');
    setComposerOpen(true);
  };

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setMarkdown((prev) => (prev ? `${prev}\n${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? markdown.length;
    const end = el.selectionEnd ?? markdown.length;
    const next = `${markdown.slice(0, start)}${snippet}${markdown.slice(end)}`;
    setMarkdown(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const caret = start + snippet.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!markdown.trim()) return;
    onSaveNote({
      id: editingNoteId ?? undefined,
      surface,
      diagramId,
      nodeId,
      nodeLabel,
      title: title.trim() || `${nodeLabel} Note`,
      markdown: markdown.trim(),
      color,
      pinnedOnCanvas,
    });
    setComposerOpen(false);
    setEditingNoteId(null);
    setTitle('');
    setMarkdown('');
  };

  return (
    <div
      data-testid="node-sticky-notes-panel"
      className="pt-3 border-t border-slate-200/60 dark:border-white/10 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <StickyNote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            Sticky Notes
          </h3>
          <span
            data-testid="node-notes-count"
            className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
          >
            ({notes.length})
          </span>
        </div>

        {!composerOpen && (
          <button
            type="button"
            data-testid="add-node-note-btn"
            onClick={startNewNote}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] hover:opacity-90 m3-interactive whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            Add Note
          </button>
        )}
      </div>

      {composerOpen && (
        <form
          onSubmit={handleSubmit}
          data-testid="node-note-composer"
          className="p-3 rounded-2xl glass-inset space-y-2.5 border border-slate-200/70 dark:border-white/10"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              {editingNoteId ? 'Edit Sticky Note' : `New Note for ${nodeLabel}`}
            </span>
            <div className="inline-flex items-center p-0.5 rounded-full glass-surface text-[10px] font-semibold">
              <button
                type="button"
                data-testid="note-mode-write"
                onClick={() => setPreviewMode('write')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                  previewMode === 'write'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Edit3 className="w-2.5 h-2.5" />
                Write
              </button>
              <button
                type="button"
                data-testid="note-mode-preview"
                onClick={() => setPreviewMode('preview')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                  previewMode === 'preview'
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Eye className="w-2.5 h-2.5" />
                Preview
              </button>
            </div>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Sticky note title (optional)"
            aria-label="Sticky note title"
            data-testid="node-note-title-input"
            className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />

          {/* Explicit color picker with swatches + text labels */}
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Sticky note color">
            {STICKY_NOTE_COLORS.map((c) => {
              const meta = STICKY_NOTE_COLOR_META[c];
              const selected = color === c;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`note-color-${c}`}
                  onClick={() => setColor(c)}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10.5px] font-semibold border m3-interactive whitespace-nowrap ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                      : 'border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/10'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full border ${meta.swatchClass}`} />
                  {meta.label}
                </button>
              );
            })}
          </div>

          {previewMode === 'write' ? (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => insertSnippet('### ')}
                  title="Insert heading"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-white/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:text-[var(--accent)]"
                >
                  <Heading3 className="w-3 h-3" />
                  H3
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('**bold**')}
                  title="Insert bold text"
                  className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-white/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:text-[var(--accent)]"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('`code`')}
                  title="Insert inline code"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded bg-white/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:text-[var(--accent)]"
                >
                  <Code className="w-3 h-3" />
                  Code
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('- [ ] ')}
                  title="Insert checklist item"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-white/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:text-[var(--accent)]"
                >
                  <CheckSquare className="w-3 h-3" />
                  Task
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('- ')}
                  title="Insert list item"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-white/70 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:text-[var(--accent)]"
                >
                  <List className="w-3 h-3" />
                  List
                </button>
              </div>

              <textarea
                ref={textareaRef}
                rows={4}
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
                placeholder={'Supports Markdown:\n### SLA Target\n- [x] Verify **quorum**\n- Check `max_events`'}
                aria-label="Sticky note markdown content"
                data-testid="node-note-markdown-input"
                className="w-full p-2.5 text-xs font-mono leading-relaxed rounded-xl bg-white/85 dark:bg-slate-900/75 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-y"
              />
            </div>
          ) : (
            <div
              data-testid="node-note-markdown-preview"
              className={`p-3 rounded-xl border ${STICKY_NOTE_COLOR_META[color].surfaceClass}`}
            >
              {markdown.trim() ? (
                <SimpleMarkdownView markdown={markdown} />
              ) : (
                <p className="text-[11px] opacity-70">Enter Markdown content to preview.</p>
              )}
            </div>
          )}

          {showPinControl && (
            <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pinnedOnCanvas}
                onChange={(e) => setPinnedOnCanvas(e.target.checked)}
                data-testid="note-pin-canvas-toggle"
                className="accent-[var(--accent)] rounded"
              />
              <span>Pin sticky note directly on diagram canvas</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setComposerOpen(false);
                setEditingNoteId(null);
              }}
              className="px-3 py-1.5 text-[11px] font-semibold rounded-full glass-surface text-slate-700 dark:text-slate-200 hover:opacity-85"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!markdown.trim()}
              data-testid="save-node-note-btn"
              className="px-3.5 py-1.5 text-[11px] font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-45 m3-interactive"
            >
              {editingNoteId ? 'Update Note' : 'Save Note'}
            </button>
          </div>
        </form>
      )}

      {notes.length === 0 ? (
        !composerOpen && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            No sticky notes attached to <span className="font-semibold">{nodeLabel}</span> yet. Add Markdown checklists, SLAs, or review notes.
          </p>
        )
      ) : (
        <div data-testid="node-notes-list" className="space-y-2.5">
          {notes.map((note) => {
            const meta = STICKY_NOTE_COLOR_META[note.color];
            return (
              <article
                key={note.id}
                data-testid={`node-note-card-${note.id}`}
                className={`p-3 rounded-2xl border shadow-xs space-y-2 ${meta.surfaceClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold opacity-80">
                      <span className={`w-2 h-2 rounded-full border ${meta.swatchClass}`} />
                      <span>{meta.label}</span>
                      {showPinControl && note.pinnedOnCanvas && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Pinned on canvas</span>
                        </>
                      )}
                    </div>
                    <h4 className="text-xs font-bold leading-snug mt-0.5">{note.title}</h4>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {showPinControl && onTogglePin && (
                      <button
                        type="button"
                        onClick={() => onTogglePin(note.id)}
                        aria-label={
                          note.pinnedOnCanvas ? 'Unpin note from canvas' : 'Pin note on canvas'
                        }
                        title={note.pinnedOnCanvas ? 'Unpin from canvas' : 'Pin on canvas'}
                        className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                      >
                        {note.pinnedOnCanvas ? (
                          <Pin className="w-3 h-3 fill-current" />
                        ) : (
                          <PinOff className="w-3 h-3 opacity-70" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startEditNote(note)}
                      aria-label={`Edit ${note.title}`}
                      data-testid={`edit-node-note-${note.id}`}
                      className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.id)}
                      aria-label={`Delete ${note.title}`}
                      data-testid={`delete-node-note-${note.id}`}
                      className="p-1 rounded-lg hover:bg-red-500/15 text-red-700 dark:text-red-300"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <SimpleMarkdownView markdown={note.markdown} />
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
