export type ShortcutCategory =
  | 'global'
  | 'navigation'
  | 'diagrams'
  | 'bookmarks';

export interface KeyboardShortcutEntry {
  id: string;
  category: ShortcutCategory;
  categoryLabel: string;
  keys: string[];
  label: string;
  description: string;
  actionId?: string;
}

export const SHORTCUT_CATEGORIES: readonly {
  id: 'all' | ShortcutCategory;
  label: string;
}[] = [
  { id: 'all', label: 'All Shortcuts' },
  { id: 'global', label: 'Global' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'diagrams', label: 'Diagrams Canvas' },
  { id: 'bookmarks', label: 'Bookmarks & Docs' },
] as const;

export const KEYBOARD_SHORTCUTS: readonly KeyboardShortcutEntry[] = [
  {
    id: 'open-shortcuts',
    category: 'global',
    categoryLabel: 'Global',
    keys: ['?'],
    label: 'Keyboard shortcuts cheat sheet',
    description: 'Open or close this keyboard shortcuts reference modal from anywhere.',
  },
  {
    id: 'global-search',
    category: 'global',
    categoryLabel: 'Global',
    keys: ['⌘', 'K'],
    label: 'Search repositories & symbols',
    description: 'Open instant full-text search across Sphinx, Zensical, Cargo, and OpenAPI.',
    actionId: 'open-search',
  },
  {
    id: 'toggle-theme',
    category: 'global',
    categoryLabel: 'Global',
    keys: ['⇧', 'D'],
    label: 'Toggle Light / Dark mode',
    description: 'Switch between luminous Light and Dark Liquid Glass workspace themes.',
    actionId: 'toggle-dark-mode',
  },
  {
    id: 'close-overlay',
    category: 'global',
    categoryLabel: 'Global',
    keys: ['Esc'],
    label: 'Close active modal or menu',
    description: 'Dismiss open dialogs, dropdown menus, or fullscreen diagram viewports.',
  },
  {
    id: 'open-bookmarks',
    category: 'bookmarks',
    categoryLabel: 'Bookmarks & Docs',
    keys: ['⇧', 'B'],
    label: 'Open Saved Bookmarks & Collections',
    description: 'Browse, filter, and manage categorized collections of docs, endpoints, and diagrams.',
    actionId: 'open-bookmarks',
  },
  {
    id: 'quick-bookmark',
    category: 'bookmarks',
    categoryLabel: 'Bookmarks & Docs',
    keys: ['M'],
    label: 'Quick-save active item to collection',
    description: 'Bookmark or unbookmark the active documentation page, API endpoint, or diagram.',
    actionId: 'quick-bookmark',
  },
  {
    id: 'export-markdown',
    category: 'bookmarks',
    categoryLabel: 'Bookmarks & Docs',
    keys: ['⇧', 'E'],
    label: 'Open Offline Markdown / PDF Export',
    description: 'Export current documentation or multi-repo bundle as Markdown or annotated PDF.',
    actionId: 'open-export',
  },
  {
    id: 'nav-docs',
    category: 'navigation',
    categoryLabel: 'Navigation',
    keys: ['Alt', '1'],
    label: 'Go to Documentation',
    description: 'Jump directly to the multi-project documentation reader.',
    actionId: 'view:docs',
  },
  {
    id: 'nav-api',
    category: 'navigation',
    categoryLabel: 'Navigation',
    keys: ['Alt', '2'],
    label: 'Go to API Reference',
    description: 'Jump to REST Explorer, OpenAPI 3.1, GraphAPI, and live testing console.',
    actionId: 'view:api',
  },
  {
    id: 'nav-diagrams',
    category: 'navigation',
    categoryLabel: 'Navigation',
    keys: ['Alt', '3'],
    label: 'Go to Architecture Diagrams',
    description: 'Jump to Mermaid Studio and Interactive Architecture Blueprint canvas.',
    actionId: 'view:diagrams',
  },
  {
    id: 'nav-stack',
    category: 'navigation',
    categoryLabel: 'Navigation',
    keys: ['Alt', '4'],
    label: 'Go to Languages & Frameworks',
    description: 'Explore cross-language SDK and runtime stack recommendations.',
    actionId: 'view:stack',
  },
  {
    id: 'nav-dependencies',
    category: 'navigation',
    categoryLabel: 'Navigation',
    keys: ['Alt', '5'],
    label: 'Go to Dependency Graph',
    description: 'Inspect cross-repository runtime, FFI, and intersphinx dependencies.',
    actionId: 'view:dependencies',
  },
  {
    id: 'diagram-zoom-in',
    category: 'diagrams',
    categoryLabel: 'Diagrams Canvas',
    keys: ['+'],
    label: 'Zoom in diagram canvas',
    description: 'Step zoom level up by 25% when a Mermaid or Blueprint canvas is focused.',
  },
  {
    id: 'diagram-zoom-out',
    category: 'diagrams',
    categoryLabel: 'Diagrams Canvas',
    keys: ['-'],
    label: 'Zoom out diagram canvas',
    description: 'Step zoom level down by 25% when a Mermaid or Blueprint canvas is focused.',
  },
  {
    id: 'diagram-reset',
    category: 'diagrams',
    categoryLabel: 'Diagrams Canvas',
    keys: ['0'],
    label: 'Reset diagram pan & zoom',
    description: 'Restore diagram canvas to 100% scale and centered (0, 0) pan offset.',
  },
  {
    id: 'diagram-fit',
    category: 'diagrams',
    categoryLabel: 'Diagrams Canvas',
    keys: ['F'],
    label: 'Fit diagram to viewport',
    description: 'Scale wide or tall architecture diagrams cleanly inside the active viewport.',
  },
  {
    id: 'diagram-pan-arrows',
    category: 'diagrams',
    categoryLabel: 'Diagrams Canvas',
    keys: ['←', '↑', '↓', '→'],
    label: 'Pan diagram directionally',
    description: 'Nudge diagram canvas viewport smoothly in any cardinal direction.',
  },
] as const;

export interface MinimalKeyboardTarget {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

/**
 * Returns true if the event target is an editable text control where single-key shortcuts
 * (like `?` or `m`) must not intercept normal typing.
 */
export function isEditableEventTarget(
  target: MinimalKeyboardTarget | EventTarget | null | undefined
): boolean {
  if (!target || typeof target !== 'object') return false;
  const candidate = target as MinimalKeyboardTarget;
  if (candidate.isContentEditable) return true;
  const tag = (candidate.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  const role =
    typeof candidate.getAttribute === 'function'
      ? candidate.getAttribute('role')
      : null;
  if (role === 'textbox' || role === 'searchbox' || role === 'combobox') {
    return true;
  }
  return false;
}

/**
 * Determines whether a keyboard event should toggle the `?` Keyboard Shortcuts Cheat Sheet modal.
 */
export function isQuestionMarkShortcut(event: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: MinimalKeyboardTarget | EventTarget | null;
}): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (isEditableEventTarget(event.target)) return false;
  return event.key === '?';
}

/**
 * Filters keyboard shortcuts by category and free-text query across label, description, category, and keys.
 */
export function filterKeyboardShortcuts(
  shortcuts: readonly KeyboardShortcutEntry[],
  options: {
    category?: 'all' | ShortcutCategory;
    query?: string;
  }
): KeyboardShortcutEntry[] {
  const category = options.category ?? 'all';
  const normalizedQuery = (options.query ?? '').trim().toLowerCase();

  return shortcuts.filter((item) => {
    if (category !== 'all' && item.category !== category) {
      return false;
    }
    if (!normalizedQuery) return true;

    const haystack = [
      item.label,
      item.description,
      item.categoryLabel,
      item.keys.join(' '),
      item.keys.join('+'),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}
