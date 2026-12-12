import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Keyboard, RotateCcw, Search, X } from 'lucide-react';
import {
  KEYBOARD_SHORTCUTS,
  SHORTCUT_CATEGORIES,
  filterKeyboardShortcuts,
  type ShortcutCategory,
} from '../utils/keyboardShortcuts';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  onExecuteAction?: (actionId: string) => void;
}

export function KeyboardShortcutsModal({
  open,
  onClose,
  onExecuteAction,
}: KeyboardShortcutsModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ShortcutCategory>('all');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCategory('all');
    const frame = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const filteredShortcuts = useMemo(
    () => filterKeyboardShortcuts(KEYBOARD_SHORTCUTS, { category, query }),
    [category, query]
  );

  const groupedShortcuts = useMemo(() => {
    const groups: {
      category: ShortcutCategory;
      label: string;
      items: typeof filteredShortcuts;
    }[] = [];

    const order: ShortcutCategory[] = [
      'global',
      'bookmarks',
      'navigation',
      'diagrams',
    ];

    for (const cat of order) {
      const items = filteredShortcuts.filter((s) => s.category === cat);
      if (items.length > 0) {
        groups.push({
          category: cat,
          label: items[0].categoryLabel,
          items,
        });
      }
    }
    return groups;
  }, [filteredShortcuts]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts cheat sheet"
      data-testid="keyboard-shortcuts-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] rounded-[28px] glass-modal overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/60 dark:border-white/10 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] flex items-center justify-center shrink-0">
              <Keyboard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                Keyboard Shortcuts Cheat Sheet
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Press <kbd className="px-1.5 py-0.5 rounded-md glass-inset font-mono text-[11px] text-slate-800 dark:text-slate-200">?</kbd> anytime outside text inputs to toggle this reference.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts modal"
            data-testid="close-shortcuts-modal"
            className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Category Filter Toolbar */}
        <div className="px-5 sm:px-6 py-3 border-b border-slate-200/60 dark:border-white/10 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter shortcuts by action, key, or workspace..."
              aria-label="Filter keyboard shortcuts"
              data-testid="shortcuts-search-input"
              className="w-full pl-9 pr-8 py-2 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear shortcut filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Shortcut categories"
            className="flex flex-wrap items-center gap-1"
          >
            {SHORTCUT_CATEGORIES.map((cat) => {
              const isSelected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`shortcuts-cat-${cat.id}`}
                  onClick={() => setCategory(cat.id)}
                  className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                    isSelected
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grouped Shortcut Reference List */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-5">
          {groupedShortcuts.length === 0 ? (
            <div
              data-testid="shortcuts-empty-state"
              className="py-10 text-center space-y-3"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No keyboard shortcuts match &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] m3-interactive"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset filter
              </button>
            </div>
          ) : (
            groupedShortcuts.map((group) => (
              <section key={group.category} className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-200/60 dark:border-white/10">
                  <h3>{group.label}</h3>
                  <span className="font-mono tabular-nums text-[11px]">
                    {group.items.length}
                  </span>
                </div>

                <div className="divide-y divide-slate-200/50 dark:divide-white/8">
                  {group.items.map((shortcut) => (
                    <div
                      key={shortcut.id}
                      data-testid={`shortcut-row-${shortcut.id}`}
                      className="py-2.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {shortcut.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {shortcut.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center gap-1">
                          {shortcut.keys.map((keyLabel, idx) => (
                            <span
                              key={`${shortcut.id}-${keyLabel}-${idx}`}
                              className="inline-flex items-center gap-1"
                            >
                              {idx > 0 && shortcut.keys.length <= 2 && (
                                <span
                                  aria-hidden="true"
                                  className="text-[10px] text-slate-400 dark:text-slate-500"
                                >
                                  +
                                </span>
                              )}
                              <kbd className="min-w-[26px] h-6 px-2 inline-flex items-center justify-center rounded-lg glass-inset font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100 shadow-2xs">
                                {keyLabel}
                              </kbd>
                            </span>
                          ))}
                        </div>

                        {shortcut.actionId && onExecuteAction && (
                          <button
                            type="button"
                            data-testid={`shortcut-run-${shortcut.id}`}
                            aria-label={`Trigger ${shortcut.label}`}
                            onClick={() => {
                              onClose();
                              onExecuteAction(shortcut.actionId!);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full glass-inset text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] m3-interactive whitespace-nowrap"
                          >
                            <span>Run</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Footer Tip */}
        <div className="px-5 sm:px-6 py-3 border-t border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span>
            Single-key shortcuts automatically pause while typing inside search boxes or code editors.
          </span>
          <span className="font-mono tabular-nums">
            {filteredShortcuts.length} of {KEYBOARD_SHORTCUTS.length} shortcuts
          </span>
        </div>
      </div>
    </div>
  );
}
