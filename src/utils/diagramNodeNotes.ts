export type StickyNoteColor = 'amber' | 'sky' | 'emerald' | 'rose';
export type DiagramNoteSurface = 'canvas' | 'mermaid';

export interface DiagramNodeNote {
  id: string;
  surface: DiagramNoteSurface;
  diagramId: string;
  nodeId: string;
  nodeLabel: string;
  title: string;
  markdown: string;
  color: StickyNoteColor;
  pinnedOnCanvas: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertDiagramNodeNoteInput {
  id?: string;
  surface: DiagramNoteSurface;
  diagramId: string;
  nodeId: string;
  nodeLabel: string;
  title: string;
  markdown: string;
  color: StickyNoteColor;
  pinnedOnCanvas?: boolean;
}

export type InlineMarkdownSpan =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; label: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; spans: InlineMarkdownSpan[] }
  | { type: 'paragraph'; spans: InlineMarkdownSpan[] }
  | {
      type: 'list';
      ordered: boolean;
      items: { checked: boolean | null; spans: InlineMarkdownSpan[] }[];
    }
  | { type: 'blockquote'; spans: InlineMarkdownSpan[] }
  | { type: 'code'; language: string; content: string };

export const DIAGRAM_NODE_NOTES_STORAGE_KEY = 'docatlas_diagram_node_notes_v1';

export const STICKY_NOTE_COLORS: StickyNoteColor[] = ['amber', 'sky', 'emerald', 'rose'];

export const STICKY_NOTE_COLOR_META: Record<
  StickyNoteColor,
  {
    label: string;
    swatchClass: string;
    badgeClass: string;
    surfaceClass: string;
    svgStroke: string;
    svgBgLight: string;
    svgBgDark: string;
  }
> = {
  amber: {
    label: 'Amber',
    swatchClass: 'bg-amber-400 border-amber-500',
    badgeClass:
      'bg-amber-100/90 text-amber-900 border-amber-300/80 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-600/50',
    surfaceClass:
      'bg-amber-50/95 border-amber-300/85 text-slate-900 dark:bg-amber-950/55 dark:border-amber-500/40 dark:text-amber-50',
    svgStroke: '#d97706',
    svgBgLight: 'rgba(255, 251, 235, 0.96)',
    svgBgDark: 'rgba(46, 29, 8, 0.94)',
  },
  sky: {
    label: 'Blue',
    swatchClass: 'bg-sky-400 border-sky-500',
    badgeClass:
      'bg-sky-100/90 text-sky-900 border-sky-300/80 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-500/50',
    surfaceClass:
      'bg-sky-50/95 border-sky-300/85 text-slate-900 dark:bg-sky-950/55 dark:border-sky-500/40 dark:text-sky-50',
    svgStroke: '#0284c7',
    svgBgLight: 'rgba(240, 249, 255, 0.96)',
    svgBgDark: 'rgba(11, 34, 58, 0.94)',
  },
  emerald: {
    label: 'Green',
    swatchClass: 'bg-emerald-400 border-emerald-500',
    badgeClass:
      'bg-emerald-100/90 text-emerald-900 border-emerald-300/80 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-500/50',
    surfaceClass:
      'bg-emerald-50/95 border-emerald-300/85 text-slate-900 dark:bg-emerald-950/55 dark:border-emerald-500/40 dark:text-emerald-50',
    svgStroke: '#059669',
    svgBgLight: 'rgba(236, 253, 245, 0.96)',
    svgBgDark: 'rgba(9, 43, 33, 0.94)',
  },
  rose: {
    label: 'Rose',
    swatchClass: 'bg-rose-400 border-rose-500',
    badgeClass:
      'bg-rose-100/90 text-rose-900 border-rose-300/80 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-500/50',
    surfaceClass:
      'bg-rose-50/95 border-rose-300/85 text-slate-900 dark:bg-rose-950/55 dark:border-rose-500/40 dark:text-rose-50',
    svgStroke: '#e11d48',
    svgBgLight: 'rgba(255, 241, 242, 0.96)',
    svgBgDark: 'rgba(54, 15, 26, 0.94)',
  },
};

export const INITIAL_DIAGRAM_NODE_NOTES: DiagramNodeNote[] = [
  {
    id: 'note-canvas-aether-failover',
    surface: 'canvas',
    diagramId: 'interactive-architecture-blueprint',
    nodeId: 'bp-aether',
    nodeLabel: 'Aether Core',
    title: 'Failover Quorum Guard',
    markdown:
      '### Quorum Budget\n- Keep **error ratio** below `1.5%`\n- [x] Verify **EWMA** delta sync before shift',
    color: 'amber',
    pinnedOnCanvas: true,
    createdAt: '2026-12-10T18:00:00.000Z',
    updatedAt: '2026-12-10T18:00:00.000Z',
  },
  {
    id: 'note-mermaid-wal-flush',
    surface: 'mermaid',
    diagramId: 'diag-system-arch',
    nodeId: 'wal segmentwriter',
    nodeLabel: 'WAL SegmentWriter',
    title: 'io_uring Direct I/O SLA',
    markdown:
      '### Flush Alignment\n- **4KB** sector alignment enforced\n- [ ] Benchmark NVMe queue depth `>= 64`',
    color: 'sky',
    pinnedOnCanvas: true,
    createdAt: '2026-12-10T18:05:00.000Z',
    updatedAt: '2026-12-10T18:05:00.000Z',
  },
];

export function normalizeDiagramNodeKey(
  surface: DiagramNoteSurface,
  nodeIdOrLabel: string
): string {
  const collapsed = nodeIdOrLabel.replace(/\s+/g, ' ').trim();
  return surface === 'canvas' ? collapsed : collapsed.toLowerCase();
}

function isStickyColor(value: unknown): value is StickyNoteColor {
  return value === 'amber' || value === 'sky' || value === 'emerald' || value === 'rose';
}

function isDiagramNoteSurface(value: unknown): value is DiagramNoteSurface {
  return value === 'canvas' || value === 'mermaid';
}

function sanitizeDiagramNodeNote(item: unknown): DiagramNodeNote | null {
  if (!item || typeof item !== 'object') return null;
  const candidate = item as Record<string, unknown>;
  if (
    typeof candidate.id !== 'string' ||
    !isDiagramNoteSurface(candidate.surface) ||
    typeof candidate.diagramId !== 'string' ||
    typeof candidate.nodeId !== 'string' ||
    typeof candidate.nodeLabel !== 'string' ||
    typeof candidate.markdown !== 'string'
  ) {
    return null;
  }

  return {
    id: candidate.id,
    surface: candidate.surface,
    diagramId: candidate.diagramId,
    nodeId: normalizeDiagramNodeKey(candidate.surface, candidate.nodeId),
    nodeLabel: candidate.nodeLabel,
    title:
      typeof candidate.title === 'string' && candidate.title.trim().length > 0
        ? candidate.title.trim()
        : candidate.nodeLabel,
    markdown: candidate.markdown,
    color: isStickyColor(candidate.color) ? candidate.color : 'amber',
    pinnedOnCanvas:
      typeof candidate.pinnedOnCanvas === 'boolean' ? candidate.pinnedOnCanvas : true,
    createdAt:
      typeof candidate.createdAt === 'string'
        ? candidate.createdAt
        : '2026-12-10T18:00:00.000Z',
    updatedAt:
      typeof candidate.updatedAt === 'string'
        ? candidate.updatedAt
        : '2026-12-10T18:00:00.000Z',
  };
}

export function loadDiagramNodeNotes(
  storage: Pick<Storage, 'getItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): DiagramNodeNote[] {
  try {
    if (!storage) return INITIAL_DIAGRAM_NODE_NOTES;
    const raw = storage.getItem(DIAGRAM_NODE_NOTES_STORAGE_KEY);
    if (raw === null) return INITIAL_DIAGRAM_NODE_NOTES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return INITIAL_DIAGRAM_NODE_NOTES;
    return parsed
      .map(sanitizeDiagramNodeNote)
      .filter((note): note is DiagramNodeNote => note !== null);
  } catch {
    return INITIAL_DIAGRAM_NODE_NOTES;
  }
}

export function saveDiagramNodeNotes(
  notes: DiagramNodeNote[],
  storage: Pick<Storage, 'setItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): void {
  try {
    storage?.setItem(DIAGRAM_NODE_NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Ignore storage write errors in restricted browser environments
  }
}

export function getNotesForNode(
  notes: DiagramNodeNote[],
  surface: DiagramNoteSurface,
  diagramId: string,
  nodeIdOrLabel: string
): DiagramNodeNote[] {
  const key = normalizeDiagramNodeKey(surface, nodeIdOrLabel);
  if (!key) return [];
  return notes.filter(
    (note) =>
      note.surface === surface &&
      note.diagramId === diagramId &&
      normalizeDiagramNodeKey(surface, note.nodeId) === key
  );
}

export function getNotesForDiagram(
  notes: DiagramNodeNote[],
  surface: DiagramNoteSurface,
  diagramId: string
): DiagramNodeNote[] {
  return notes.filter((note) => note.surface === surface && note.diagramId === diagramId);
}

export function getAnnotatedNodeKeysForDiagram(
  notes: DiagramNodeNote[],
  surface: DiagramNoteSurface,
  diagramId: string
): Set<string> {
  const keys = new Set<string>();
  for (const note of notes) {
    if (note.surface === surface && note.diagramId === diagramId) {
      keys.add(normalizeDiagramNodeKey(surface, note.nodeId));
    }
  }
  return keys;
}

export function upsertDiagramNodeNote(
  notes: DiagramNodeNote[],
  input: UpsertDiagramNodeNoteInput,
  nowIso: string = new Date().toISOString()
): DiagramNodeNote[] {
  const normalizedNodeId = normalizeDiagramNodeKey(input.surface, input.nodeId);
  const cleanTitle = input.title.trim() || input.nodeLabel.trim() || 'Sticky Note';
  const cleanMarkdown = input.markdown.trim();

  if (!normalizedNodeId || !cleanMarkdown) {
    return notes;
  }

  if (input.id) {
    const idx = notes.findIndex((n) => n.id === input.id);
    if (idx >= 0) {
      const existing = notes[idx];
      const updated: DiagramNodeNote = {
        ...existing,
        nodeId: normalizedNodeId,
        nodeLabel: input.nodeLabel.trim() || existing.nodeLabel,
        title: cleanTitle,
        markdown: cleanMarkdown,
        color: input.color,
        pinnedOnCanvas: input.pinnedOnCanvas ?? existing.pinnedOnCanvas,
        updatedAt: nowIso,
      };
      return [...notes.slice(0, idx), updated, ...notes.slice(idx + 1)];
    }
  }

  const created: DiagramNodeNote = {
    id:
      input.id ??
      `note-${input.surface}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    surface: input.surface,
    diagramId: input.diagramId,
    nodeId: normalizedNodeId,
    nodeLabel: input.nodeLabel.trim() || normalizedNodeId,
    title: cleanTitle,
    markdown: cleanMarkdown,
    color: input.color,
    pinnedOnCanvas: input.pinnedOnCanvas ?? true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return [created, ...notes];
}

export function deleteDiagramNodeNote(
  notes: DiagramNodeNote[],
  noteId: string
): DiagramNodeNote[] {
  return notes.filter((note) => note.id !== noteId);
}

export function togglePinNodeNote(
  notes: DiagramNodeNote[],
  noteId: string,
  nowIso: string = new Date().toISOString()
): DiagramNodeNote[] {
  return notes.map((note) =>
    note.id === noteId
      ? { ...note, pinnedOnCanvas: !note.pinnedOnCanvas, updatedAt: nowIso }
      : note
  );
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseInlineMarkdown(text: string): InlineMarkdownSpan[] {
  const spans: InlineMarkdownSpan[] = [];
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      spans.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('**') && token.endsWith('**')) {
      spans.push({ type: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      spans.push({ type: 'italic', text: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
        spans.push({
          type: 'link',
          label: linkMatch[1],
          href: linkMatch[2].trim(),
        });
      } else {
        spans.push({ type: 'text', text: linkMatch ? linkMatch[1] : token });
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    spans.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return spans.length > 0 ? spans : [{ type: 'text', text }];
}

/**
 * Pure, XSS-safe subset Markdown parser for node sticky notes.
 * Produces structured AST blocks rendered strictly via React JSX.
 */
export function parseSimpleMarkdown(markdown: string): MarkdownBlock[] {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block ```lang ... ```
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push({
        type: 'code',
        language,
        content: codeLines.join('\n'),
      });
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({
        type: 'heading',
        level,
        spans: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({
        type: 'blockquote',
        spans: parseInlineMarkdown(quoteLines.join(' ')),
      });
      continue;
    }

    // Unordered list or task checklist (- item / * item / - [x] item)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: { checked: boolean | null; spans: InlineMarkdownSpan[] }[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const lineContent = lines[i].trim().replace(/^[-*]\s+/, '');
        const checkMatch = /^\[([ xX])\]\s+(.*)$/.exec(lineContent);
        if (checkMatch) {
          items.push({
            checked: checkMatch[1].toLowerCase() === 'x',
            spans: parseInlineMarkdown(checkMatch[2]),
          });
        } else {
          items.push({
            checked: null,
            spans: parseInlineMarkdown(lineContent),
          });
        }
        i += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list (1. item)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: { checked: boolean | null; spans: InlineMarkdownSpan[] }[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const lineContent = lines[i].trim().replace(/^\d+\.\s+/, '');
        items.push({
          checked: null,
          spans: parseInlineMarkdown(lineContent),
        });
        i += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const nextTrimmed = lines[i].trim();
      if (
        !nextTrimmed ||
        nextTrimmed.startsWith('```') ||
        /^(#{1,3})\s+/.test(nextTrimmed) ||
        nextTrimmed.startsWith('>') ||
        /^[-*]\s+/.test(nextTrimmed) ||
        /^\d+\.\s+/.test(nextTrimmed)
      ) {
        break;
      }
      paraLines.push(nextTrimmed);
      i += 1;
    }
    blocks.push({
      type: 'paragraph',
      spans: parseInlineMarkdown(paraLines.join(' ')),
    });
  }

  return blocks;
}
