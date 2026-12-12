import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  FolderPlus,
  GitGraph,
  Pencil,
  Plus,
  Search,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import {
  computeCollectionCounts,
  filterSavedBookmarks,
  getItemCollectionIds,
  isItemBookmarked,
  type BookmarkEntityKind,
  type BookmarkItemInput,
  type BookmarkStoreState,
  type CollectionAccentTag,
  type SavedBookmarkItem,
} from '../utils/bookmarkCollections';

const COLLECTION_TAG_STYLES: Record<CollectionAccentTag, string> = {
  cobalt: 'text-blue-600 dark:text-blue-400',
  emerald: 'text-emerald-600 dark:text-emerald-400',
  amber: 'text-amber-600 dark:text-amber-400',
  violet: 'text-violet-600 dark:text-violet-400',
  rose: 'text-rose-600 dark:text-rose-400',
};

const KIND_LABELS: Record<BookmarkEntityKind, string> = {
  doc: 'Documentation',
  api: 'API Endpoint',
  diagram: 'Diagram',
};

function KindIcon({
  kind,
  className = 'w-3.5 h-3.5',
}: {
  kind: BookmarkEntityKind;
  className?: string;
}) {
  if (kind === 'api') return <Webhook className={className} />;
  if (kind === 'diagram') return <GitGraph className={className} />;
  return <BookOpen className={className} />;
}

export interface BookmarkControllerProps {
  store: BookmarkStoreState;
  onToggleCollection: (item: BookmarkItemInput, collectionId: string) => void;
  onCreateCollectionAndSave: (
    name: string,
    colorTag: CollectionAccentTag,
    itemToAssign?: BookmarkItemInput
  ) => { ok: boolean; error?: string };
  onOpenManager: (initialCollectionId?: string) => void;
}

interface BookmarkCollectionPickerProps extends BookmarkControllerProps {
  item: BookmarkItemInput;
  align?: 'left' | 'right';
}

export function BookmarkCollectionPicker({
  item,
  store,
  onToggleCollection,
  onCreateCollectionAndSave,
  onOpenManager,
  align = 'right',
}: BookmarkCollectionPickerProps) {
  const [open, setOpen] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColColor, setNewColColor] = useState<CollectionAccentTag>('violet');
  const [formError, setFormError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 320,
  });
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.min(320, Math.max(260, window.innerWidth - 24));
    const preferredLeft = align === 'right' ? rect.right - width : rect.left;
    const left = Math.max(12, Math.min(preferredLeft, window.innerWidth - width - 12));
    const top = Math.min(rect.bottom + 8, Math.max(12, window.innerHeight - 360));
    setCoords({ top, left, width });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onViewportChange = () => updatePosition();
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, updatePosition]);

  const saved = isItemBookmarked(store, item.kind, item.targetId);
  const assignedIds = getItemCollectionIds(store, item.kind, item.targetId);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateCollectionAndSave(newColName, newColColor, item);
    if (!res.ok) {
      setFormError(res.error ?? 'Unable to create collection.');
      return;
    }
    setNewColName('');
    setFormError(null);
  };

  return (
    <div className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          saved
            ? `Saved ${item.title} in ${assignedIds.length} ${
                assignedIds.length === 1 ? 'collection' : 'collections'
              }. Manage collections`
            : `Bookmark ${item.title} to a collection`
        }
        data-testid={`bookmark-trigger-${item.kind}`}
        data-bookmarked={saved ? 'true' : 'false'}
        onClick={() => {
          setOpen((v) => !v);
          setFormError(null);
        }}
        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap shrink-0 ${
          saved
            ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]'
            : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
        }`}
      >
        <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
        <span>
          {saved
            ? assignedIds.length > 1
              ? `Saved (${assignedIds.length})`
              : 'Saved'
            : 'Bookmark'}
        </span>
        <ChevronDown
          className={`w-3 h-3 opacity-75 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Save ${item.title} to collections`}
            data-testid="bookmark-picker-popover"
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
            }}
            className="fixed p-3 rounded-2xl glass-modal shadow-xl z-50 space-y-3"
          >
          <div className="pb-2 border-b border-slate-200/60 dark:border-white/10">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Save to Collection
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {KIND_LABELS[item.kind]} · {item.title}
            </p>
          </div>

          {/* Collection Checkboxes */}
          <div
            role="group"
            aria-label="Available bookmark collections"
            className="max-h-48 overflow-y-auto space-y-1 pr-0.5"
          >
            {store.collections.map((col) => {
              const checked = assignedIds.includes(col.id);
              return (
                <button
                  key={col.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  data-testid={`bookmark-picker-col-${col.id}`}
                  onClick={() => onToggleCollection(item, col.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                    checked
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'hover:bg-slate-900/6 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{col.name}</p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {col.description}
                    </p>
                  </div>
                  <span
                    className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 border ${
                      checked
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Inline Create Custom Collection Form */}
          <form
            onSubmit={handleCreateSubmit}
            className="pt-2.5 border-t border-slate-200/60 dark:border-white/10 space-y-2"
          >
            <label
              htmlFor={`new-col-input-${item.kind}`}
              className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
            >
              Create custom collection
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id={`new-col-input-${item.kind}`}
                type="text"
                value={newColName}
                onChange={(e) => {
                  setNewColName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g., Failover Audit"
                data-testid="bookmark-new-collection-input"
                className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <select
                aria-label="Collection color tag"
                value={newColColor}
                onChange={(e) => setNewColColor(e.target.value as CollectionAccentTag)}
                className="px-2 py-1.5 text-[11px] rounded-full glass-inset text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="violet">Violet</option>
                <option value="cobalt">Cobalt</option>
                <option value="emerald">Emerald</option>
                <option value="amber">Amber</option>
                <option value="rose">Rose</option>
              </select>
              <button
                type="submit"
                data-testid="bookmark-create-collection-btn"
                aria-label="Create custom collection and save item"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] m3-interactive whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {formError && (
              <p
                role="alert"
                data-testid="bookmark-collection-error"
                className="text-[11px] text-rose-600 dark:text-rose-400"
              >
                {formError}
              </p>
            )}
          </form>

          <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between">
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {store.bookmarks.length} total saved
            </span>
            <button
              type="button"
              data-testid="bookmark-open-manager-link"
              onClick={() => {
                setOpen(false);
                onOpenManager(assignedIds[0]);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              <span>Manage collections</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

interface BookmarksCollectionsModalProps {
  open: boolean;
  initialCollectionId?: string | 'all';
  store: BookmarkStoreState;
  onClose: () => void;
  onNavigateBookmark: (item: SavedBookmarkItem) => void;
  onToggleItemCollection: (item: SavedBookmarkItem, collectionId: string) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
  onCreateCollection: (
    name: string,
    colorTag: CollectionAccentTag
  ) => { ok: boolean; error?: string; collectionId?: string };
  onRenameCollection: (
    collectionId: string,
    nextName: string
  ) => { ok: boolean; error?: string };
  onDeleteCollection: (collectionId: string) => void;
}

export function BookmarksCollectionsModal({
  open,
  initialCollectionId = 'all',
  store,
  onClose,
  onNavigateBookmark,
  onToggleItemCollection,
  onRemoveBookmark,
  onCreateCollection,
  onRenameCollection,
  onDeleteCollection,
}: BookmarksCollectionsModalProps) {
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | 'all'>(
    initialCollectionId
  );
  const [kindFilter, setKindFilter] = useState<BookmarkEntityKind | 'all'>('all');
  const [query, setQuery] = useState('');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newCollectionColor, setNewCollectionColor] =
    useState<CollectionAccentTag>('violet');
  const [createError, setCreateError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (
      initialCollectionId !== 'all' &&
      store.collections.some((c) => c.id === initialCollectionId)
    ) {
      setSelectedCollectionId(initialCollectionId);
    } else {
      setSelectedCollectionId('all');
    }
    setCreateError(null);
    setRenamingId(null);
    setRenameError(null);
  }, [open, initialCollectionId, store.collections]);

  const counts = useMemo(() => computeCollectionCounts(store), [store]);

  const visibleItems = useMemo(
    () =>
      filterSavedBookmarks(store, {
        collectionId: selectedCollectionId,
        kind: kindFilter,
        query,
      }),
    [store, selectedCollectionId, kindFilter, query]
  );

  if (!open) return null;

  const activeCollection =
    selectedCollectionId === 'all'
      ? null
      : store.collections.find((c) => c.id === selectedCollectionId) ?? null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateCollection(newCollectionName, newCollectionColor);
    if (!res.ok) {
      setCreateError(res.error ?? 'Unable to create collection.');
      return;
    }
    setNewCollectionName('');
    setCreateError(null);
    if (res.collectionId) {
      setSelectedCollectionId(res.collectionId);
    }
  };

  const handleRenameSubmit = (collectionId: string) => {
    const res = onRenameCollection(collectionId, renameDraft);
    if (!res.ok) {
      setRenameError(res.error ?? 'Unable to rename collection.');
      return;
    }
    setRenamingId(null);
    setRenameError(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved bookmarks and categorized collections"
      data-testid="bookmarks-collections-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] rounded-[28px] glass-modal overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/60 dark:border-white/10 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4 fill-current" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                Saved Bookmarks &amp; Categorized Collections
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Organize documentation pages, REST API endpoints, and architecture diagrams for 1-click access.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bookmarks and collections modal"
            data-testid="close-bookmarks-modal"
            className="p-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-Column Body: Categorized Collections Rail + Saved Items Workspace */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[270px_1fr] divide-y md:divide-y-0 md:divide-x divide-slate-200/60 dark:divide-white/10 overflow-hidden">
          {/* Left Rail: Collections List & Custom Collection Creator */}
          <div className="p-4 flex flex-col justify-between gap-4 overflow-y-auto">
            <div className="space-y-1.5">
              <p className="px-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Collections ({store.collections.length})
              </p>

              <button
                type="button"
                data-testid="collection-tab-all"
                onClick={() => setSelectedCollectionId('all')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-2xl text-xs font-semibold m3-interactive ${
                  selectedCollectionId === 'all'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/8'
                }`}
              >
                <span>All Saved Items</span>
                <span className="font-mono tabular-nums text-[11px]">
                  {store.bookmarks.length}
                </span>
              </button>

              {store.collections.map((col) => {
                const isSelected = selectedCollectionId === col.id;
                const count = counts[col.id] ?? 0;
                const isRenaming = renamingId === col.id;

                return (
                  <div
                    key={col.id}
                    data-testid={`collection-item-${col.id}`}
                    className={`rounded-2xl p-1 transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent-border)]'
                        : 'hover:bg-slate-900/5 dark:hover:bg-white/6'
                    }`}
                  >
                    {isRenaming ? (
                      <div className="p-1.5 space-y-1.5">
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => {
                            setRenameDraft(e.target.value);
                            if (renameError) setRenameError(null);
                          }}
                          aria-label={`Rename ${col.name}`}
                          data-testid={`rename-collection-input-${col.id}`}
                          className="w-full px-2.5 py-1 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        />
                        {renameError && (
                          <p role="alert" className="text-[10.5px] text-rose-600 dark:text-rose-400">
                            {renameError}
                          </p>
                        )}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRenameSubmit(col.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(null);
                              setRenameError(null);
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-full glass-inset text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          data-testid={`collection-tab-${col.id}`}
                          onClick={() => setSelectedCollectionId(col.id)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-1.5 text-left"
                        >
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold truncate ${
                              isSelected
                                ? 'text-[var(--accent)]'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <Bookmark
                              aria-hidden="true"
                              className={`w-3 h-3 shrink-0 ${COLLECTION_TAG_STYLES[col.colorTag]}`}
                            />
                            <span className="truncate">{col.name}</span>
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                            {count}
                          </span>
                        </button>

                        <div className="flex items-center shrink-0 pr-1">
                          <button
                            type="button"
                            aria-label={`Rename collection ${col.name}`}
                            data-testid={`rename-collection-btn-${col.id}`}
                            onClick={() => {
                              setRenamingId(col.id);
                              setRenameDraft(col.name);
                              setRenameError(null);
                            }}
                            className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          {store.collections.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Delete collection ${col.name}`}
                              data-testid={`delete-collection-btn-${col.id}`}
                              onClick={() => {
                                if (selectedCollectionId === col.id) {
                                  setSelectedCollectionId('all');
                                }
                                onDeleteCollection(col.id);
                              }}
                              className="p-1 rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* New Collection Creator in Modal Sidebar */}
            <form
              onSubmit={handleCreateSubmit}
              className="pt-3 border-t border-slate-200/60 dark:border-white/10 space-y-2"
            >
              <label
                htmlFor="modal-new-collection-input"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>New Collection</span>
              </label>
              <input
                id="modal-new-collection-input"
                type="text"
                value={newCollectionName}
                onChange={(e) => {
                  setNewCollectionName(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="Collection name..."
                data-testid="modal-new-collection-input"
                className="w-full px-3 py-1.5 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="New collection accent color"
                  value={newCollectionColor}
                  onChange={(e) =>
                    setNewCollectionColor(e.target.value as CollectionAccentTag)
                  }
                  className="px-2.5 py-1.5 text-[11px] rounded-full glass-inset text-slate-700 dark:text-slate-200 focus:outline-none"
                >
                  <option value="violet">Violet tag</option>
                  <option value="cobalt">Cobalt tag</option>
                  <option value="emerald">Emerald tag</option>
                  <option value="amber">Amber tag</option>
                  <option value="rose">Rose tag</option>
                </select>
                <button
                  type="submit"
                  data-testid="modal-create-collection-btn"
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] m3-interactive whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create</span>
                </button>
              </div>
              {createError && (
                <p
                  role="alert"
                  data-testid="modal-create-collection-error"
                  className="text-[11px] text-rose-600 dark:text-rose-400"
                >
                  {createError}
                </p>
              )}
            </form>
          </div>

          {/* Right Pane: Filter Bar & Saved Items List */}
          <div className="p-4 sm:p-5 flex flex-col gap-4 min-h-0 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {activeCollection ? activeCollection.name : 'All Saved Bookmarks'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeCollection
                    ? activeCollection.description
                    : 'Across documentation pages, API endpoints, and architecture diagrams.'}
                </p>
              </div>

              {/* Entity Kind Filter */}
              <div
                role="tablist"
                aria-label="Filter bookmarks by resource type"
                className="flex flex-wrap items-center gap-1 p-0.5 rounded-full glass-inset"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'doc', label: 'Docs' },
                    { id: 'api', label: 'API' },
                    { id: 'diagram', label: 'Diagrams' },
                  ] as const
                ).map((tab) => {
                  const isActive = kindFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      data-testid={`bookmarks-kind-${tab.id}`}
                      onClick={() => setKindFilter(tab.id)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                        isActive
                          ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search Saved Bookmarks */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search saved docs, endpoints, diagrams, or collections..."
                aria-label="Search saved bookmarks"
                data-testid="bookmarks-search-input"
                className="w-full pl-9 pr-8 py-2 text-xs rounded-full glass-inset text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear bookmark search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Saved Bookmarks List */}
            {visibleItems.length === 0 ? (
              <div
                data-testid="bookmarks-empty-state"
                className="py-12 px-4 text-center rounded-2xl glass-inset space-y-2"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {store.bookmarks.length === 0
                    ? 'No saved bookmarks yet.'
                    : 'No bookmarks match the current collection or search filter.'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Use the Bookmark button on any documentation page, REST API endpoint, or architecture diagram (or press <kbd className="px-1.5 py-0.5 rounded glass-surface font-mono text-[10px]">M</kbd>) to save items into categorized collections.
                </p>
              </div>
            ) : (
              <ul data-testid="bookmarks-saved-list" className="space-y-2.5">
                {visibleItems.map((item) => (
                  <li
                    key={item.id}
                    data-testid={`saved-bookmark-${item.id}`}
                    className="p-3.5 rounded-2xl glass-inset flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        data-testid={`open-bookmark-${item.id}`}
                        onClick={() => {
                          onNavigateBookmark(item);
                          onClose();
                        }}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1 group"
                      >
                        <span className="mt-0.5 w-7 h-7 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                          <KindIcon kind={item.kind} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-[var(--accent)]">
                              {KIND_LABELS[item.kind]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono truncate">{item.subtitle}</span>
                          </div>
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-[var(--accent)] transition-colors mt-0.5 break-all">
                            {item.title}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateBookmark(item);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] m3-interactive whitespace-nowrap"
                        >
                          <span>Open</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove bookmark ${item.title}`}
                          data-testid={`remove-bookmark-${item.id}`}
                          onClick={() => onRemoveBookmark(item.id)}
                          className="p-1.5 rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Assigned Collection Toggles */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/50 dark:border-white/10">
                      <span className="text-[10.5px] text-slate-500 dark:text-slate-400 mr-1">
                        Collections:
                      </span>
                      {store.collections.map((col) => {
                        const assigned = item.collectionIds.includes(col.id);
                        return (
                          <button
                            key={col.id}
                            type="button"
                            aria-pressed={assigned}
                            onClick={() => onToggleItemCollection(item, col.id)}
                            className={`px-2.5 py-0.5 text-[11px] font-medium rounded-full m3-interactive whitespace-nowrap ${
                              assigned
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] font-semibold'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                            }`}
                          >
                            {col.name}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
