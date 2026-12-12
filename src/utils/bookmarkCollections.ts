export type BookmarkEntityKind = 'doc' | 'api' | 'diagram';

export type CollectionAccentTag =
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose';

export interface BookmarkCollection {
  id: string;
  name: string;
  description: string;
  colorTag: CollectionAccentTag;
  isSystem?: boolean;
  createdAt: string;
}

export interface SavedBookmarkItem {
  id: string;
  kind: BookmarkEntityKind;
  targetId: string;
  projectId: string;
  projectName: string;
  version?: string;
  title: string;
  subtitle: string;
  collectionIds: string[];
  savedAt: string;
}

export interface BookmarkItemInput {
  kind: BookmarkEntityKind;
  targetId: string;
  projectId: string;
  projectName: string;
  version?: string;
  title: string;
  subtitle: string;
}

export interface BookmarkStoreState {
  collections: BookmarkCollection[];
  bookmarks: SavedBookmarkItem[];
}

export const BOOKMARKS_STORAGE_KEY = 'docatlas_bookmarks_store_v1';

export function buildBookmarkId(
  kind: BookmarkEntityKind,
  targetId: string
): string {
  return `${kind}:${targetId}`;
}

export function createDefaultCollections(): BookmarkCollection[] {
  return [
    {
      id: 'col-core-arch',
      name: 'Core Architecture',
      description: 'System topology guides, ring buffers, and mesh routing designs.',
      colorTag: 'cobalt',
      isSystem: true,
      createdAt: '2026-12-01T09:00:00.000Z',
    },
    {
      id: 'col-api-contracts',
      name: 'API & Edge Contracts',
      description: 'Frequently tested REST endpoints, auth schemas, and rate limits.',
      colorTag: 'emerald',
      isSystem: true,
      createdAt: '2026-12-01T09:01:00.000Z',
    },
    {
      id: 'col-runbooks',
      name: 'Incident Runbooks',
      description: 'Failover sequences, rollback pipelines, and WAL recovery references.',
      colorTag: 'amber',
      isSystem: true,
      createdAt: '2026-12-01T09:02:00.000Z',
    },
  ];
}

export function createInitialBookmarkStore(): BookmarkStoreState {
  return {
    collections: createDefaultCollections(),
    bookmarks: [],
  };
}

export function loadBookmarkStore(rawJson: string | null): BookmarkStoreState {
  if (!rawJson) return createInitialBookmarkStore();
  try {
    const parsed = JSON.parse(rawJson) as Partial<BookmarkStoreState>;
    const collections =
      Array.isArray(parsed.collections) && parsed.collections.length > 0
        ? parsed.collections.filter(
            (c): c is BookmarkCollection =>
              Boolean(c && typeof c.id === 'string' && typeof c.name === 'string')
          )
        : createDefaultCollections();
    const validColIds = new Set(collections.map((c) => c.id));
    const bookmarks = Array.isArray(parsed.bookmarks)
      ? parsed.bookmarks
          .filter(
            (b): b is SavedBookmarkItem =>
              Boolean(
                b &&
                  typeof b.id === 'string' &&
                  typeof b.targetId === 'string' &&
                  Array.isArray(b.collectionIds)
              )
          )
          .map((b) => ({
            ...b,
            collectionIds: b.collectionIds.filter((cid) => validColIds.has(cid)),
          }))
          .filter((b) => b.collectionIds.length > 0)
      : [];

    return { collections, bookmarks };
  } catch {
    return createInitialBookmarkStore();
  }
}

export function findBookmark(
  state: BookmarkStoreState,
  kind: BookmarkEntityKind,
  targetId: string
): SavedBookmarkItem | null {
  const id = buildBookmarkId(kind, targetId);
  return state.bookmarks.find((b) => b.id === id) ?? null;
}

export function isItemBookmarked(
  state: BookmarkStoreState,
  kind: BookmarkEntityKind,
  targetId: string
): boolean {
  const found = findBookmark(state, kind, targetId);
  return Boolean(found && found.collectionIds.length > 0);
}

export function getItemCollectionIds(
  state: BookmarkStoreState,
  kind: BookmarkEntityKind,
  targetId: string
): string[] {
  return findBookmark(state, kind, targetId)?.collectionIds ?? [];
}

/**
 * Adds or removes an item from a specific collection.
 * If an item's collectionIds becomes empty, the bookmark entry is removed cleanly.
 */
export function toggleBookmarkInCollection(
  state: BookmarkStoreState,
  item: BookmarkItemInput,
  collectionId: string,
  nowIso = new Date().toISOString()
): BookmarkStoreState {
  if (!state.collections.some((c) => c.id === collectionId)) {
    return state;
  }

  const id = buildBookmarkId(item.kind, item.targetId);
  const existing = state.bookmarks.find((b) => b.id === id);

  if (!existing) {
    const created: SavedBookmarkItem = {
      ...item,
      id,
      collectionIds: [collectionId],
      savedAt: nowIso,
    };
    return {
      ...state,
      bookmarks: [created, ...state.bookmarks],
    };
  }

  const hasCollection = existing.collectionIds.includes(collectionId);
  const nextCollectionIds = hasCollection
    ? existing.collectionIds.filter((cid) => cid !== collectionId)
    : [...existing.collectionIds, collectionId];

  if (nextCollectionIds.length === 0) {
    return {
      ...state,
      bookmarks: state.bookmarks.filter((b) => b.id !== id),
    };
  }

  return {
    ...state,
    bookmarks: state.bookmarks.map((b) =>
      b.id === id
        ? {
            ...b,
            ...item,
            collectionIds: nextCollectionIds,
            savedAt: hasCollection ? b.savedAt : nowIso,
          }
        : b
    ),
  };
}

/**
 * Default collection suggestion based on entity kind when quick-saving with one click.
 */
export function inferDefaultCollectionId(
  state: BookmarkStoreState,
  kind: BookmarkEntityKind
): string {
  const preferredId =
    kind === 'api'
      ? 'col-api-contracts'
      : kind === 'diagram'
      ? 'col-core-arch'
      : 'col-core-arch';
  return (
    state.collections.find((c) => c.id === preferredId)?.id ??
    state.collections[0]?.id ??
    'col-core-arch'
  );
}

/**
 * One-click quick bookmark toggle (used by keyboard shortcut `M` or quick star/remove):
 * - If not bookmarked, saves into preferred or inferred default collection.
 * - If already bookmarked, removes bookmark completely.
 */
export function quickToggleBookmark(
  state: BookmarkStoreState,
  item: BookmarkItemInput,
  preferredCollectionId?: string,
  nowIso = new Date().toISOString()
): { nextState: BookmarkStoreState; saved: boolean; collectionName: string } {
  const id = buildBookmarkId(item.kind, item.targetId);
  const existing = state.bookmarks.find((b) => b.id === id);
  if (existing) {
    const firstColName =
      state.collections.find((c) => c.id === existing.collectionIds[0])?.name ??
      'Collection';
    return {
      nextState: {
        ...state,
        bookmarks: state.bookmarks.filter((b) => b.id !== id),
      },
      saved: false,
      collectionName: firstColName,
    };
  }

  const targetColId =
    preferredCollectionId &&
    state.collections.some((c) => c.id === preferredCollectionId)
      ? preferredCollectionId
      : inferDefaultCollectionId(state, item.kind);
  const colName =
    state.collections.find((c) => c.id === targetColId)?.name ?? 'Collection';

  return {
    nextState: toggleBookmarkInCollection(state, item, targetColId, nowIso),
    saved: true,
    collectionName: colName,
  };
}

export function removeBookmarkCompletely(
  state: BookmarkStoreState,
  bookmarkId: string
): BookmarkStoreState {
  return {
    ...state,
    bookmarks: state.bookmarks.filter((b) => b.id !== bookmarkId),
  };
}

export interface CollectionMutationResult {
  ok: boolean;
  error?: string;
  state: BookmarkStoreState;
  collection?: BookmarkCollection;
}

/**
 * Validates and creates a custom named bookmark collection.
 */
export function createBookmarkCollection(
  state: BookmarkStoreState,
  rawName: string,
  options?: {
    description?: string;
    colorTag?: CollectionAccentTag;
    nowIso?: string;
  }
): CollectionMutationResult {
  const name = rawName.trim();
  if (!name) {
    return {
      ok: false,
      error: 'Enter a collection name before creating.',
      state,
    };
  }
  if (name.length > 44) {
    return {
      ok: false,
      error: 'Collection name must be 44 characters or fewer.',
      state,
    };
  }

  const duplicate = state.collections.some(
    (c) => c.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return {
      ok: false,
      error: `A collection named "${name}" already exists.`,
      state,
    };
  }

  const nowIso = options?.nowIso ?? new Date().toISOString();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  const id = `col-${slug || 'custom'}-${nowIso.slice(-6).replace(/[^0-9]/g, '') || state.collections.length + 1}`;

  const collection: BookmarkCollection = {
    id,
    name,
    description: (options?.description ?? '').trim() || 'Custom engineer bookmark collection.',
    colorTag: options?.colorTag ?? 'violet',
    isSystem: false,
    createdAt: nowIso,
  };

  return {
    ok: true,
    state: {
      ...state,
      collections: [...state.collections, collection],
    },
    collection,
  };
}

/**
 * Renames an existing collection with duplicate and empty-name validation.
 */
export function renameBookmarkCollection(
  state: BookmarkStoreState,
  collectionId: string,
  rawNextName: string
): CollectionMutationResult {
  const name = rawNextName.trim();
  if (!name) {
    return {
      ok: false,
      error: 'Collection name cannot be empty.',
      state,
    };
  }
  const duplicate = state.collections.some(
    (c) =>
      c.id !== collectionId && c.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return {
      ok: false,
      error: `A collection named "${name}" already exists.`,
      state,
    };
  }

  let updatedCollection: BookmarkCollection | undefined;
  const nextCollections = state.collections.map((c) => {
    if (c.id !== collectionId) return c;
    updatedCollection = { ...c, name };
    return updatedCollection;
  });

  if (!updatedCollection) {
    return { ok: false, error: 'Collection not found.', state };
  }

  return {
    ok: true,
    collection: updatedCollection,
    state: {
      ...state,
      collections: nextCollections,
    },
  };
}

/**
 * Deletes a collection (preventing deleting the very last remaining collection) and prunes orphaned bookmarks.
 */
export function deleteBookmarkCollection(
  state: BookmarkStoreState,
  collectionId: string
): BookmarkStoreState {
  if (state.collections.length <= 1) {
    return state;
  }

  const nextCollections = state.collections.filter((c) => c.id !== collectionId);
  const nextBookmarks = state.bookmarks
    .map((b) => ({
      ...b,
      collectionIds: b.collectionIds.filter((cid) => cid !== collectionId),
    }))
    .filter((b) => b.collectionIds.length > 0);

  return {
    collections: nextCollections,
    bookmarks: nextBookmarks,
  };
}

export function filterSavedBookmarks(
  state: BookmarkStoreState,
  filters: {
    collectionId?: string | 'all';
    kind?: BookmarkEntityKind | 'all';
    query?: string;
  }
): SavedBookmarkItem[] {
  const collectionId = filters.collectionId ?? 'all';
  const kind = filters.kind ?? 'all';
  const query = (filters.query ?? '').trim().toLowerCase();

  return state.bookmarks
    .filter((item) => {
      if (collectionId !== 'all' && !item.collectionIds.includes(collectionId)) {
        return false;
      }
      if (kind !== 'all' && item.kind !== kind) {
        return false;
      }
      if (!query) return true;

      const colNames = item.collectionIds
        .map((cid) => state.collections.find((c) => c.id === cid)?.name ?? '')
        .join(' ');
      const haystack = [
        item.title,
        item.subtitle,
        item.projectName,
        item.version ?? '',
        item.kind,
        colNames,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    })
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function computeCollectionCounts(
  state: BookmarkStoreState
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const col of state.collections) {
    counts[col.id] = 0;
  }
  for (const item of state.bookmarks) {
    for (const cid of item.collectionIds) {
      if (cid in counts) {
        counts[cid] += 1;
      }
    }
  }
  return counts;
}
