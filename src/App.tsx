import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Boxes,
  Building2,
  CircleHelp,
  Clock,
  Download,
  GitBranch,
  GitGraph,
  History,
  Layers,
  Menu,
  Moon,
  Network,
  Palette,
  RefreshCw,
  FolderGit2,
  Rocket,
  Search,
  Settings2,
  ShieldCheck,
  Star,
  Sun,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import {
  GENERATED_DIAGRAMS,
  GENERATED_DOC_PAGES,
  GENERATED_PROJECTS,
} from './data/generatedContent';
import type {
  ApiEndpoint,
  DeploymentRecord,
  DiagramItem,
  DocFeedbackItem,
  DocLayoutType,
  DocPage,
  ProjectRepo,
  RecentlyViewedItem,
  ReleaseEntry,
  SearchResult,
  ThemePreferences,
  WorkspaceView,
} from './types/docs';
import {
  buildBacklinksMap,
  recordRecentlyViewed,
  rollbackDeployment,
  triggerDeploymentPipeline,
} from './utils/docUtils';
import { buildSearchIndex, collectSearchDocuments } from './utils/searchIndex';
import { DocumentationView } from './components/DocumentationView';
import { LanguageFrameworkGuideView } from './components/LanguageFrameworkGuideView';
import { SearchModal, SearchWorkspace } from './components/SearchComponents';
import { AdminContentManager } from './components/AdminContentManager';
import { TeamAdmin } from './components/TeamAdmin';
import { TenantAdmin } from './components/TenantAdmin';
import { TenantSwitcher } from './components/TenantSwitcher';
import { LocalWorkspaceView } from './components/LocalWorkspaceView';
import { ProjectCockpitView } from './components/ProjectCockpitView';
import { PreferencesModal } from './components/PreferencesModal';
import { useAuth } from './components/AuthGate';
import {
  createDefaultPreferences,
  isTauriRuntime,
  loadPreferences,
  savePreferences,
  type DocuverseDesktopPreferences,
} from './utils/desktopPreferences';
import {
  MarkdownExportModal,
  ThemeCustomizerModal,
  type ExportModalMode,
} from './components/Overlays';
import { DocFeedbackModal } from './components/DocFeedbackModal';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import {
  BookmarksCollectionsModal,
  type BookmarkControllerProps,
} from './components/BookmarkControls';
import {
  isEditableEventTarget,
  isQuestionMarkShortcut,
} from './utils/keyboardShortcuts';
import {
  BOOKMARKS_STORAGE_KEY,
  computeCollectionCounts,
  createBookmarkCollection,
  deleteBookmarkCollection,
  filterSavedBookmarks,
  loadBookmarkStore,
  quickToggleBookmark,
  removeBookmarkCompletely,
  renameBookmarkCollection,
  toggleBookmarkInCollection,
  type BookmarkItemInput,
  type BookmarkStoreState,
  type CollectionAccentTag,
  type SavedBookmarkItem,
} from './utils/bookmarkCollections';

const THEME_STORAGE_KEY = 'docatlas_theme_prefs_v1';
const FEEDBACK_STORAGE_KEY = 'docatlas_feedback_v1';
const RECENT_STORAGE_KEY = 'docatlas_recently_viewed_v1';

const DEFAULT_THEME: ThemePreferences = {
  mode: 'light',
  accent: 'cobalt',
  fontScale: 'standard',
  measure: 'wide',
  layout: 'standard',
};

function loadThemePrefs(): ThemePreferences {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const layout: DocLayoutType =
      parsed.layout === 'split' || parsed.layout === 'focused' ? parsed.layout : 'standard';
    return {
      mode: parsed.mode === 'dark' ? 'dark' : 'light',
      accent: parsed.accent ?? 'cobalt',
      fontScale: parsed.fontScale ?? 'standard',
      measure: parsed.measure ?? 'wide',
      layout,
    };
  } catch {
    return DEFAULT_THEME;
  }
}

function loadFeedbackItems(): DocFeedbackItem[] {
  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DocFeedbackItem[]) : [];
  } catch {
    return [];
  }
}

function loadRecentlyViewed(): RecentlyViewedItem[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentlyViewedItem[]).slice(0, 5) : [];
  } catch {
    return [];
  }
}

const NAV_ITEMS: { id: WorkspaceView; label: string; icon: typeof BookOpen }[] = [
  { id: 'docs', label: 'Documentation', icon: BookOpen },
  { id: 'cockpit', label: 'Project Cockpit', icon: Boxes },
  { id: 'workspace', label: 'Local Workspace', icon: FolderGit2 },
  { id: 'diagrams', label: 'Diagrams', icon: GitGraph },
  { id: 'stack', label: 'Languages & Frameworks', icon: Layers },
  { id: 'search', label: 'Search Index', icon: Search },
  { id: 'admin', label: 'Admin', icon: ShieldCheck },
  { id: 'team', label: 'Team & Roles', icon: Users },
  { id: 'tenant', label: 'Tenants', icon: Building2 },
];

const LazyDiagramsView = lazy(() =>
  import('./components/DiagramsView').then((module) => ({ default: module.DiagramsView }))
);

export default function App() {
  const auth = useAuth();
  const visibleNavItems = NAV_ITEMS.filter(
    (item) =>
      (item.id !== 'admin' || auth?.role !== 'viewer') &&
      (item.id !== 'team' || auth?.role === 'owner' || auth?.role === 'admin') &&
      (item.id !== 'tenant' || auth?.isPlatformAdmin)
  );
  const [projects, setProjects] = useState<ProjectRepo[]>(GENERATED_PROJECTS);
  const [docPages, setDocPages] = useState<DocPage[]>(GENERATED_DOC_PAGES);
  const [endpoints, setEndpoints] = useState<ApiEndpoint[]>([]);
  const [diagrams, setDiagrams] = useState<DiagramItem[]>(GENERATED_DIAGRAMS);
  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [indexRebuildCounter, setIndexRebuildCounter] = useState(0);

  const [activeView, setActiveView] = useState<WorkspaceView>('docs');
  const initialProject =
    GENERATED_PROJECTS.find((project) => project.id === 'docuverse') ??
    GENERATED_PROJECTS[0];
  const initialDoc =
    GENERATED_DOC_PAGES.find((doc) => doc.projectId === initialProject?.id) ??
    GENERATED_DOC_PAGES[0];
  const [activeProjectId, setActiveProjectId] = useState<string>(initialProject?.id ?? '');
  const [activeDocId, setActiveDocId] = useState<string>(initialDoc?.id ?? '');
  const [selectedVersions, setSelectedVersions] = useState<Record<string, string>>(() =>
    Object.fromEntries(GENERATED_PROJECTS.map((p) => [p.id, p.latestVersion]))
  );
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>('');
  const [selectedDiagramId, setSelectedDiagramId] = useState<string>(
    GENERATED_DIAGRAMS[0]?.id ?? ''
  );
  const [gitProjectFilter, setGitProjectFilter] = useState<string>('all');

  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(loadThemePrefs);
  const [calmMode, setCalmMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pycentric_calm_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [desktopPreferences, setDesktopPreferences] = useState<DocuverseDesktopPreferences>(
    () => createDefaultPreferences(isTauriRuntime()),
  );
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [feedbackItems, setFeedbackItems] = useState<DocFeedbackItem[]>(loadFeedbackItems);
  const [recentlyViewed, setRecentlyViewed] =
    useState<RecentlyViewedItem[]>(loadRecentlyViewed);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalMode, setExportModalMode] = useState<ExportModalMode>('markdown');
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [exportSingleTarget, setExportSingleTarget] = useState<{
    page: DocPage;
    version: string;
  } | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [bookmarkStore, setBookmarkStore] = useState<BookmarkStoreState>(() => {
    try {
      return loadBookmarkStore(localStorage.getItem(BOOKMARKS_STORAGE_KEY));
    } catch {
      return loadBookmarkStore(null);
    }
  });
  const [bookmarksModalState, setBookmarksModalState] = useState<{
    open: boolean;
    collectionId: string | 'all';
  }>({ open: false, collectionId: 'all' });
  const [sidebarCollectionId, setSidebarCollectionId] = useState<string | 'all'>('all');
  const reloadContent = useCallback(async () => {
    try {
      const response = await fetch('/api/content');
      if (!response.ok) return;
      const payload = (await response.json()) as {
        projects?: ProjectRepo[];
        docs?: DocPage[];
        diagrams?: DiagramItem[];
      };
      if (Array.isArray(payload.projects) && payload.projects.length > 0) {
        setProjects(payload.projects);
        setActiveProjectId((current) =>
          payload.projects?.some((project) => project.id === current)
            ? current
            : payload.projects?.[0]?.id ?? current
        );
        setSelectedVersions((current) =>
          Object.fromEntries(
            payload.projects?.map((project) => [
              project.id,
              current[project.id] ?? project.latestVersion,
            ]) ?? []
          )
        );
      }
      if (Array.isArray(payload.docs) && payload.docs.length > 0) {
        setDocPages(payload.docs);
        setActiveDocId((current) =>
          payload.docs?.some((doc) => doc.id === current) ? current : payload.docs?.[0]?.id ?? current
        );
      }
      if (Array.isArray(payload.diagrams) && payload.diagrams.length > 0) {
        setDiagrams(payload.diagrams);
        setSelectedDiagramId((current) =>
          payload.diagrams?.some((diagram) => diagram.id === current)
            ? current
            : payload.diagrams?.[0]?.id ?? current
        );
      }
    } catch {
      // Static deployment without the API keeps the generated bundle.
    }
  }, []);

  useEffect(() => {
    void reloadContent();
  }, [reloadContent]);

  useEffect(() => {
    let active = true;
    void loadPreferences()
      .then((stored) => {
        if (active) setDesktopPreferences(stored);
      })
      .catch(() => {
        // Keep runtime defaults when the preference file is unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  // Apply light/dark class, accent theme, and typography variables to root HTML
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themePrefs.mode === 'dark');
    document
      .querySelector('meta[name="color-scheme"]')
      ?.setAttribute('content', themePrefs.mode === 'dark' ? 'dark' : 'light');
    root.setAttribute('data-accent', themePrefs.accent);
    root.style.setProperty(
      '--doc-font-size',
      themePrefs.fontScale === 'compact'
        ? '14px'
        : themePrefs.fontScale === 'large'
        ? '17px'
        : '15px'
    );
    root.style.setProperty(
      '--doc-measure',
      themePrefs.measure === 'wide' ? '100%' : 'min(100%, 108ch)'
    );
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(themePrefs));
    } catch {
      // Ignore storage write errors in restricted iframes
    }
  }, [themePrefs]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.calm = calmMode ? 'true' : 'false';
    }
    try {
      localStorage.setItem('pycentric_calm_mode', String(calmMode));
    } catch {
      // Ignore storage write errors
    }
  }, [calmMode]);

  // Persist page feedback items
  useEffect(() => {
    try {
      localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(feedbackItems));
    } catch {
      // Ignore storage write errors in restricted iframes
    }
  }, [feedbackItems]);

  // Persist saved bookmarks & categorized collections
  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarkStore));
    } catch {
      // Ignore storage write errors in restricted iframes
    }
  }, [bookmarkStore]);

  const searchIndex = useMemo(() => {
    // Depend on indexRebuildCounter so manual rebuild refreshes index stats
    void indexRebuildCounter;
    const docs = collectSearchDocuments(
      projects,
      docPages,
      endpoints,
      diagrams,
      []
    );
    return buildSearchIndex(docs);
  }, [projects, docPages, endpoints, diagrams, indexRebuildCounter]);

  const backlinksMap = useMemo(() => buildBacklinksMap(docPages), [docPages]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const projectDocs = docPages.filter((d) => d.projectId === activeProject.id);
  const activeDoc =
    projectDocs.find((d) => d.id === activeDocId) ?? projectDocs[0] ?? docPages[0];
  const activeVersion =
    selectedVersions[activeProject.id] ?? activeProject.latestVersion;
  const activeSnapshot =
    activeDoc.snapshots[activeVersion] ??
    activeDoc.snapshots[activeProject.latestVersion] ??
    Object.values(activeDoc.snapshots)[0];
  const activePageFeedback = useMemo(
    () => feedbackItems.filter((item) => item.docId === activeDoc.id),
    [feedbackItems, activeDoc.id]
  );

  // Track last 5 documentation pages visited by the user
  useEffect(() => {
    if (activeView !== 'docs') return;
    setRecentlyViewed((prev) => {
      const next = recordRecentlyViewed(
        prev,
        {
          docId: activeDoc.id,
          projectId: activeProject.id,
          title: activeDoc.title,
          projectName: activeProject.name,
          version: activeVersion,
          viewedAt: new Date().toISOString(),
        },
        5
      );
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors in restricted iframes
      }
      return next;
    });
  }, [activeView, activeDoc.id, activeDoc.title, activeProject.id, activeProject.name, activeVersion]);

  const isFocusedDoc = activeView === 'docs' && themePrefs.layout === 'focused';
  const isSplitDoc = activeView === 'docs' && themePrefs.layout === 'split';

  const getActiveBookmarkableItem = useCallback((): BookmarkItemInput | null => {
    if (activeView === 'docs') {
      return {
        kind: 'doc',
        targetId: activeDoc.id,
        projectId: activeProject.id,
        projectName: activeProject.name,
        version: activeVersion,
        title: activeDoc.title,
        subtitle: `${activeProject.name} · ${activeVersion}`,
      };
    }
    if (activeView === 'api') {
      const ep =
        endpoints.find((item) => item.id === selectedEndpointId) ?? endpoints[0];
      if (!ep) return null;
      const projName =
        projects.find((p) => p.id === ep.projectId)?.name ?? ep.projectId;
      return {
        kind: 'api',
        targetId: ep.id,
        projectId: ep.projectId,
        projectName: projName,
        version: ep.version,
        title: `${ep.method} ${ep.path}`,
        subtitle: `${projName} · ${ep.version}`,
      };
    }
    if (activeView === 'diagrams') {
      const diag =
        diagrams.find((item) => item.id === selectedDiagramId) ?? diagrams[0];
      if (!diag) return null;
      const projName =
        projects.find((p) => p.id === diag.projectId)?.name ?? diag.projectId;
      return {
        kind: 'diagram',
        targetId: diag.id,
        projectId: diag.projectId,
        projectName: projName,
        title: diag.title,
        subtitle: `${projName} · ${diag.kind}`,
      };
    }
    return null;
  }, [
    activeView,
    activeDoc,
    activeProject,
    activeVersion,
    endpoints,
    selectedEndpointId,
    diagrams,
    selectedDiagramId,
    projects,
  ]);

  // Global keyboard shortcuts (?, Cmd/Ctrl+K, Shift+B, Shift+D, Shift+E, M, Alt+1..5, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((open) => !open);
        return;
      }

      if (e.key === 'Escape') {
        setSearchModalOpen(false);
        setThemeModalOpen(false);
        setExportModalOpen(false);
        setFeedbackModalOpen(false);
        setMobileNavOpen(false);
        setShortcutsModalOpen(false);
        setBookmarksModalState((prev) =>
          prev.open ? { ...prev, open: false } : prev
        );
        return;
      }

      if (isQuestionMarkShortcut(e)) {
        e.preventDefault();
        setShortcutsModalOpen((open) => !open);
        return;
      }

      if (isEditableEventTarget(e.target)) {
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const altViewMap: Record<string, WorkspaceView> = {
          '1': 'docs',
          '2': 'api',
          '3': 'diagrams',
          '4': 'stack',
          '5': 'dependencies',
        };
        const targetView = altViewMap[e.key];
        if (targetView) {
          e.preventDefault();
          setActiveView(targetView);
        }
        return;
      }

      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'b') {
          e.preventDefault();
          setBookmarksModalState((prev) => ({
            open: !prev.open,
            collectionId: 'all',
          }));
          return;
        }
        if (lower === 'd') {
          e.preventDefault();
          setThemePrefs((p) => ({
            ...p,
            mode: p.mode === 'dark' ? 'light' : 'dark',
          }));
          return;
        }
        if (lower === 'e') {
          e.preventDefault();
          setExportSingleTarget(null);
          setExportModalMode('markdown');
          setExportModalOpen(true);
          return;
        }
      }

      if (!e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm') {
        const activeItem = getActiveBookmarkableItem();
        if (activeItem) {
          e.preventDefault();
          setBookmarkStore((prev) => quickToggleBookmark(prev, activeItem).nextState);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [getActiveBookmarkableItem]);

  const handleToggleCollection = (item: BookmarkItemInput, collectionId: string) => {
    setBookmarkStore((prev) => toggleBookmarkInCollection(prev, item, collectionId));
  };

  const handleCreateCollectionAndSave = (
    name: string,
    colorTag: CollectionAccentTag,
    itemToAssign?: BookmarkItemInput
  ): { ok: boolean; error?: string; collectionId?: string } => {
    const res = createBookmarkCollection(bookmarkStore, name, { colorTag });
    if (!res.ok || !res.collection) {
      return { ok: false, error: res.error };
    }
    const nextState = itemToAssign
      ? toggleBookmarkInCollection(res.state, itemToAssign, res.collection.id)
      : res.state;
    setBookmarkStore(nextState);
    return { ok: true, collectionId: res.collection.id };
  };

  const handleRenameCollection = (
    collectionId: string,
    nextName: string
  ): { ok: boolean; error?: string } => {
    const res = renameBookmarkCollection(bookmarkStore, collectionId, nextName);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    setBookmarkStore(res.state);
    return { ok: true };
  };

  const handleDeleteCollection = (collectionId: string) => {
    if (sidebarCollectionId === collectionId) {
      setSidebarCollectionId('all');
    }
    setBookmarkStore((prev) => deleteBookmarkCollection(prev, collectionId));
  };

  const handleRemoveBookmark = (bookmarkId: string) => {
    setBookmarkStore((prev) => removeBookmarkCompletely(prev, bookmarkId));
  };

  const handleNavigateBookmark = (item: SavedBookmarkItem) => {
    if (item.kind === 'doc') {
      handleNavigateRef(item.targetId, item.projectId, item.version);
    } else if (item.kind === 'api') {
      setSelectedEndpointId(item.targetId);
      setActiveView('api');
    } else if (item.kind === 'diagram') {
      setSelectedDiagramId(item.targetId);
      setActiveView('diagrams');
    }
    setMobileNavOpen(false);
  };

  const handleExecuteShortcutAction = (actionId: string) => {
    if (actionId === 'open-search') {
      setSearchModalOpen(true);
    } else if (actionId === 'toggle-dark-mode') {
      setThemePrefs((p) => ({
        ...p,
        mode: p.mode === 'dark' ? 'light' : 'dark',
      }));
    } else if (actionId === 'open-bookmarks') {
      setBookmarksModalState({ open: true, collectionId: 'all' });
    } else if (actionId === 'quick-bookmark') {
      const item = getActiveBookmarkableItem();
      if (item) {
        setBookmarkStore((prev) => quickToggleBookmark(prev, item).nextState);
      }
    } else if (actionId === 'open-export') {
      setExportSingleTarget(null);
      setExportModalMode('markdown');
      setExportModalOpen(true);
    } else if (actionId.startsWith('view:')) {
      const view = actionId.slice(5) as WorkspaceView;
      setActiveView(view);
    }
  };

  const bookmarkController: BookmarkControllerProps = {
    store: bookmarkStore,
    onToggleCollection: handleToggleCollection,
    onCreateCollectionAndSave: handleCreateCollectionAndSave,
    onOpenManager: (initialCollectionId) =>
      setBookmarksModalState({
        open: true,
        collectionId: initialCollectionId ?? 'all',
      }),
  };

  const sidebarCollectionCounts = useMemo(
    () => computeCollectionCounts(bookmarkStore),
    [bookmarkStore]
  );

  const sidebarVisibleBookmarks = useMemo(
    () =>
      filterSavedBookmarks(bookmarkStore, {
        collectionId: sidebarCollectionId,
      }).slice(0, 5),
    [bookmarkStore, sidebarCollectionId]
  );

  const handleAddFeedback = (item: Omit<DocFeedbackItem, 'id' | 'createdAt'>) => {
    const now = new Date();
    const createdAt = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;
    const newEntry: DocFeedbackItem = {
      ...item,
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt,
    };
    setFeedbackItems((prev) => [newEntry, ...prev]);
  };

  const handleDeleteFeedback = (id: string) => {
    setFeedbackItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    const firstDoc = docPages.find((d) => d.projectId === projectId);
    if (firstDoc) setActiveDocId(firstDoc.id);
    setActiveView('docs');
    setMobileNavOpen(false);
  };

  const handleNavigateRef = (
    targetDocId: string,
    targetProjectId: string,
    targetVersion?: string
  ) => {
    setActiveProjectId(targetProjectId);
    setActiveDocId(targetDocId);
    if (targetVersion) {
      setSelectedVersions((prev) => ({ ...prev, [targetProjectId]: targetVersion }));
    }
    setActiveView('docs');
  };

  const handleChangeVersion = (projectId: string, version: string) => {
    setSelectedVersions((prev) => ({ ...prev, [projectId]: version }));
  };

  const handleSwitchProjectVersion = (
    projectId: string,
    version: string,
    docId?: string
  ) => {
    setActiveProjectId(projectId);
    setSelectedVersions((prev) => ({ ...prev, [projectId]: version }));
    const targetDoc =
      (docId ? docPages.find((d) => d.id === docId) : null) ??
      docPages.find((d) => d.projectId === projectId);
    if (targetDoc) setActiveDocId(targetDoc.id);
    setActiveView('docs');
  };

  const handleNavigateSearchResult = (res: SearchResult) => {
    const { doc } = res;
    if (doc.targetView === 'docs') {
      handleNavigateRef(doc.targetId, doc.projectId, doc.version);
    } else if (doc.targetView === 'api') {
      setSelectedEndpointId(doc.targetId);
      setActiveView('api');
    } else if (doc.targetView === 'diagrams') {
      setSelectedDiagramId(doc.targetId);
      setActiveView('diagrams');
    } else if (doc.targetView === 'releases') {
      setActiveView('releases');
    }
  };

  const handleAddGeneratedEndpoints = (newEndpoints: ApiEndpoint[]) => {
    setEndpoints((prev) => {
      const existingIds = new Set(newEndpoints.map((e) => e.id));
      return [...newEndpoints, ...prev.filter((e) => !existingIds.has(e.id))];
    });
  };

  const handleUpdateDiagramCode = (id: string, nextCode: string) => {
    setDiagrams((prev) =>
      prev.map((d) => (d.id === id ? { ...d, mermaidCode: nextCode } : d))
    );
  };

  const handleTriggerDeployment = (opts: {
    projectId: string;
    version: string;
    simulateFailure: boolean;
  }) => {
    const proj = projects.find((p) => p.id === opts.projectId);
    if (!proj) return;
    setDeployments((prev) =>
      triggerDeploymentPipeline(prev, {
        projectId: proj.id,
        version: opts.version,
        engine: proj.engine,
        simulateFailure: opts.simulateFailure,
        triggeredBy: 'Portal Operator',
      })
    );
  };

  const handleRollback = (projectId: string, targetHealthyId?: string) => {
    setDeployments((prev) => rollbackDeployment(prev, projectId, targetHealthyId).deployments);
  };

  const handleDownloadReleaseNotes = (release: ReleaseEntry, projectName: string) => {
    const md = [
      `# ${projectName} ${release.version} Release Notes`,
      '',
      `Date: ${release.date} · Commit: ${release.tagSha}`,
      '',
      release.summary,
      '',
      '## Changes',
      ...release.highlights.map((h) => `- **${h.type}**: ${h.text}`),
      ...(release.migrationNote ? ['', '## Migration Note', release.migrationNote] : []),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${release.projectId}-${release.version}-release-notes.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const currentBreadcrumb = useMemo(() => {
    if (activeView === 'docs') {
      return `${activeProject.name} / ${activeVersion} / ${activeDoc.title}`;
    }
    const navLabel = NAV_ITEMS.find((n) => n.id === activeView)?.label ?? 'Workspace';
    return `DocAtlas / ${navLabel}`;
  }, [activeView, activeProject.name, activeVersion, activeDoc.title]);

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200/60 dark:border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveView('docs');
            setMobileNavOpen(false);
          }}
          className="text-lg font-extrabold font-display tracking-[-0.03em] text-slate-900 dark:text-slate-50 whitespace-nowrap"
        >
          DocAtlas
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className={`${isFocusedDoc ? '' : 'lg:hidden'} p-2 rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Workspace Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <nav aria-label="Workspace sections" className="space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-full m3-interactive whitespace-nowrap ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold shadow-xs ring-1 ring-[var(--accent-border)]'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/8'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Integrated Repositories List with Live Star Counts */}
        <div
          data-testid="sidebar-repositories-section"
          className="pt-4 border-t border-slate-200/60 dark:border-white/10"
        >
          <div className="px-3.5 mb-2.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Boxes className="w-3.5 h-3.5" />
              Repositories
            </span>
            <span className="font-mono tabular-nums">{projects.length}</span>
          </div>
          <ul className="space-y-1.5">
            {projects.map((proj) => {
              const isSelected = activeView === 'docs' && activeProject.id === proj.id;
              const currentVer = selectedVersions[proj.id] ?? proj.latestVersion;
              return (
                <li key={proj.id}>
                  <button
                    type="button"
                    data-testid={`sidebar-repo-${proj.id}`}
                    onClick={() => handleSelectProject(proj.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-2xl m3-interactive ${
                      isSelected
                        ? 'glass-inset text-slate-900 dark:text-slate-50 shadow-xs ring-1 ring-[var(--accent-border)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/6'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{proj.name}</span>
                      <div className="inline-flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {currentVer}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        {proj.engine} · {proj.language}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Saved Categorized Bookmark Collections Quick-Access */}
        <div
          data-testid="sidebar-bookmarks-section"
          className="pt-4 border-t border-slate-200/60 dark:border-white/10"
        >
          <div className="px-3.5 mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5" />
              Saved Collections
            </span>
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                data-testid="sidebar-open-bookmarks-modal"
                onClick={() => {
                  setBookmarksModalState({
                    open: true,
                    collectionId: sidebarCollectionId,
                  });
                  setMobileNavOpen(false);
                }}
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
              >
                Manage
              </button>
              <span className="font-mono tabular-nums">
                {bookmarkStore.bookmarks.length}
              </span>
            </div>
          </div>

          <div className="px-2.5 mb-2">
            <select
              aria-label="Filter sidebar bookmarks by collection"
              data-testid="sidebar-collection-select"
              value={sidebarCollectionId}
              onChange={(e) => setSidebarCollectionId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-full glass-inset text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <option value="all">
                All Collections ({bookmarkStore.bookmarks.length})
              </option>
              {bookmarkStore.collections.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name} ({sidebarCollectionCounts[col.id] ?? 0})
                </option>
              ))}
            </select>
          </div>

          {sidebarVisibleBookmarks.length === 0 ? (
            <p className="px-3.5 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              Bookmark docs, API endpoints, or diagrams for 1-click access.
            </p>
          ) : (
            <ul className="space-y-1">
              {sidebarVisibleBookmarks.map((item) => {
                const ItemIcon =
                  item.kind === 'api'
                    ? Webhook
                    : item.kind === 'diagram'
                    ? GitGraph
                    : BookOpen;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-testid={`sidebar-bookmark-${item.id}`}
                      onClick={() => handleNavigateBookmark(item)}
                      className="w-full flex items-start gap-2 text-left px-3.5 py-2 rounded-2xl text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/6 m3-interactive"
                    >
                      <ItemIcon className="w-3.5 h-3.5 mt-0.5 text-[var(--accent)] shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-medium truncate">
                          {item.title}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {item.subtitle}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Recently Viewed Documentation Pages (last 5 visited) */}
        {recentlyViewed.length > 0 && (
          <div
            data-testid="recently-viewed-sidebar"
            className="pt-4 border-t border-slate-200/60 dark:border-white/10"
          >
            <div className="px-3.5 mb-2.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Recently Viewed
              </span>
              <span className="font-mono tabular-nums">{recentlyViewed.length}/5</span>
            </div>
            <ul className="space-y-1">
              {recentlyViewed.map((item) => {
                const isCurrent = activeView === 'docs' && activeDoc.id === item.docId;
                return (
                  <li key={item.docId}>
                    <button
                      type="button"
                      onClick={() => {
                        handleNavigateRef(item.docId, item.projectId, item.version);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 rounded-2xl m3-interactive ${
                        isCurrent
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/6'
                      }`}
                    >
                      <span className="block text-xs font-medium truncate">
                        {item.title}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.projectName} · {item.version}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Bottom Theme & Dark Mode Controls */}
      <div className="p-3.5 border-t border-slate-200/60 dark:border-white/10 flex items-center gap-2 shrink-0">
        <button
          type="button"
          data-testid="sidebar-calm-toggle"
          aria-pressed={calmMode}
          onClick={() => setCalmMode((c) => !c)}
          title="Toggle Calm Mode (reduced motion and softer contrast)"
          className={`inline-flex items-center justify-center px-3 py-2 text-xs font-semibold rounded-full glass-inset m3-interactive whitespace-nowrap ${
            calmMode ? 'text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-500/40' : 'text-slate-700 dark:text-slate-200'
          }`}
        >
          {calmMode ? 'Calm On' : 'Calm'}
        </button>
        <button
          type="button"
          onClick={() => setThemeModalOpen(true)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
        >
          <Palette className="w-3.5 h-3.5" />
          Theme
        </button>
        <button
          type="button"
          onClick={() =>
            setThemePrefs((p) => ({ ...p, mode: p.mode === 'dark' ? 'light' : 'dark' }))
          }
          aria-label={
            themePrefs.mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
          }
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
        >
          {themePrefs.mode === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              Light
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-indigo-600" />
              Dark
            </>
          )}
        </button>
      </div>
      <div className="px-3.5 pb-3 text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
        Built by PyCentric. Internal use only.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex m3-liquid-canvas text-slate-900 dark:text-slate-100">
      {/* Floating Material 3 Expressive Liquid Glass Sidebar */}
      <aside
        className={`${
          isFocusedDoc ? 'hidden' : 'hidden lg:block'
        } w-[268px] shrink-0 sticky top-3 h-[calc(100vh-1.5rem)] my-3 ml-3 rounded-[28px] glass-rail overflow-hidden`}
      >
        {sidebarContent}
      </aside>

      {/* Slide-over Navigation Drawer (mobile & focused layout) */}
      {mobileNavOpen && (
        <div
          className={`fixed inset-0 z-40 ${isFocusedDoc ? '' : 'lg:hidden'} flex bg-slate-950/45 backdrop-blur-xs p-3`}
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-[276px] max-w-[85vw] h-full rounded-[28px] glass-modal overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Floating Liquid Glass App Bar */}
        <header className="sticky top-3 z-30 mx-2 sm:mx-5 mt-3 min-h-14 py-1.5 sm:py-0 px-2.5 sm:px-4 rounded-2xl sm:rounded-full glass-topbar flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-3 max-w-[calc(100vw-1rem)] sm:max-w-none">
          <div className="flex items-center gap-1 sm:gap-2.5 min-w-0 shrink">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className={`${isFocusedDoc ? '' : 'lg:hidden'} p-1.5 sm:p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive shrink-0`}
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="sm:hidden text-xs font-extrabold font-display tracking-tight text-slate-900 dark:text-slate-100 truncate">
              DocAtlas
            </span>
            <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
              {currentBreadcrumb}
            </span>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1 sm:gap-1.5 min-w-0 flex-1 sm:flex-initial">
            <button
              type="button"
              aria-label="Search repositories"
              onClick={() => setSearchModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 xl:px-3.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-200 glass-inset rounded-full hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden xl:inline">Search repositories</span>
              <span className="hidden sm:inline xl:hidden">Search</span>
              <kbd className="hidden xl:inline font-mono text-[10px] text-slate-500 dark:text-slate-400 ml-0.5">
                ⌘K
              </kbd>
            </button>

            {/* Saved Bookmarks & Categorized Collections Button */}
            <button
              type="button"
              data-testid="topbar-bookmarks-btn"
              aria-label="Open saved bookmarks and collections"
              title="Saved bookmarks & collections (Shift+B)"
              onClick={() =>
                setBookmarksModalState({ open: true, collectionId: 'all' })
              }
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1.5 sm:py-2 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap shrink-0 ${
                bookmarkStore.bookmarks.length > 0
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]'
                  : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${
                  bookmarkStore.bookmarks.length > 0 ? 'fill-current' : ''
                }`}
              />
              <span className="hidden xl:inline">Bookmarks</span>
              <span className="font-mono tabular-nums text-[11px]">
                {bookmarkStore.bookmarks.length}
              </span>
            </button>

            {/* Tenant Switcher */}
            <TenantSwitcher />

            {/* Keyboard Shortcuts Cheat Sheet Help Button (?) */}
            <button
              type="button"
              data-testid="topbar-shortcuts-help-btn"
              aria-label="Keyboard shortcuts cheat sheet"
              title="Keyboard shortcuts (?)"
              onClick={() => setShortcutsModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 sm:py-2 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
            >
              <CircleHelp className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              <kbd className="hidden md:inline font-mono text-[10px] text-slate-500 dark:text-slate-400">
                ?
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setPreferencesOpen(true)}
              aria-label="Open desktop preferences"
              title="Desktop preferences"
              className="inline-flex items-center justify-center w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 sm:py-2 rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline ml-1.5">Preferences</span>
            </button>

            {/* Material 3 Expressive Liquid Glass Dark Mode Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={themePrefs.mode === 'dark'}
              aria-label="Toggle dark mode"
              data-testid="dark-mode-toggle"
              onClick={() =>
                setThemePrefs((p) => ({ ...p, mode: p.mode === 'dark' ? 'light' : 'dark' }))
              }
              className="inline-flex items-center gap-2 p-1 md:pl-1.5 md:pr-3 md:py-1 rounded-full glass-inset hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors duration-200 ${
                  themePrefs.mode === 'dark'
                    ? 'bg-[var(--accent)]'
                    : 'bg-slate-300/90 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-white dark:bg-slate-950 shadow-sm transition-transform duration-200 ${
                    themePrefs.mode === 'dark' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                >
                  {themePrefs.mode === 'dark' ? (
                    <Moon className="w-3 h-3 text-[var(--accent)]" />
                  ) : (
                    <Sun className="w-3 h-3 text-amber-500" />
                  )}
                </span>
              </span>
              <span className="hidden md:inline text-xs font-semibold text-slate-700 dark:text-slate-200">
                {themePrefs.mode === 'dark' ? 'Dark' : 'Light'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setExportSingleTarget(null);
                setExportModalMode('markdown');
                setExportModalOpen(true);
              }}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Offline .md</span>
              <span className="sm:hidden">Export</span>
            </button>
          </div>
        </header>

        {/* Active Workspace Viewport */}
        <main className="flex-1 w-full max-w-[96%] mx-auto px-3 sm:px-5 py-5">
          {activeView === 'docs' && (
            <DocumentationView
              projects={projects}
              allDocs={docPages}
              activeProject={activeProject}
              activeVersion={activeVersion}
              activeDoc={activeDoc}
              projectDocs={projectDocs}
              backlinks={backlinksMap[activeDoc.id] ?? []}
              pageFeedback={activePageFeedback}
              layout={themePrefs.layout}
              darkMode={themePrefs.mode === 'dark'}
              accent={themePrefs.accent}
              bookmarkController={bookmarkController}
              onSelectDoc={setActiveDocId}
              onChangeVersion={handleChangeVersion}
              onChangeLayout={(layout) => setThemePrefs((p) => ({ ...p, layout }))}
              onNavigateRef={handleNavigateRef}
              onOpenExportSingle={(page, version) => {
                setExportSingleTarget({ page, version });
                setExportModalMode('markdown');
                setExportModalOpen(true);
              }}
              onOpenPdfPreview={(page, version) => {
                setExportSingleTarget({ page, version });
                setExportModalMode('pdf');
                setExportModalOpen(true);
              }}
              onOpenFeedback={() => setFeedbackModalOpen(true)}
              onOpenGitForDoc={() => undefined}
            />
          )}

          {activeView === 'cockpit' && <ProjectCockpitView />}

          {activeView === 'workspace' && (
            <LocalWorkspaceView
              preferences={desktopPreferences}
              onOpenPreferences={() => setPreferencesOpen(true)}
            />
          )}

          {activeView === 'diagrams' && (
            <Suspense
              fallback={
                <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                  Loading diagram workspace...
                </div>
              }
            >
              <LazyDiagramsView
                diagrams={diagrams}
                projects={projects}
                docPages={docPages}
                selectedDiagramId={selectedDiagramId}
                darkMode={themePrefs.mode === 'dark'}
                accent={themePrefs.accent}
                bookmarkController={bookmarkController}
                onSelectDiagram={setSelectedDiagramId}
                onUpdateDiagramCode={handleUpdateDiagramCode}
                onNavigateDoc={(docId, projectId) => handleNavigateRef(docId, projectId)}
              />
            </Suspense>
          )}

          {activeView === 'stack' && (
            <LanguageFrameworkGuideView
              projects={projects}
              darkMode={themePrefs.mode === 'dark'}
              onNavigateDoc={(docId, projectId) => handleNavigateRef(docId, projectId)}
            />
          )}

          {activeView === 'search' && (
            <SearchWorkspace
              index={searchIndex}
              projects={projects}
              onNavigateResult={handleNavigateSearchResult}
              onRebuildIndex={() => setIndexRebuildCounter((c) => c + 1)}
            />
          )}

          {activeView === 'admin' && <AdminContentManager onChanged={() => void reloadContent()} />}

          {activeView === 'team' && <TeamAdmin />}

          {activeView === 'tenant' && <TenantAdmin />}

          {activeView !== 'docs' &&
            activeView !== 'cockpit' &&
            activeView !== 'workspace' &&
            activeView !== 'diagrams' &&
            activeView !== 'stack' &&
            activeView !== 'search' &&
            activeView !== 'admin' &&
            activeView !== 'team' &&
            activeView !== 'tenant' && (
              <div className="rounded-[24px] glass-surface p-10 text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  This workspace is not available for ingested content yet.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Documentation, diagrams, stack guides, search, and admin are enabled. API,
                  dependency, git, release, and deployment views need generated metadata before
                  they can be enabled safely.
                </p>
              </div>
            )}
        </main>
      </div>

      {/* Overlays */}
      <SearchModal
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        index={searchIndex}
        projects={projects}
        onNavigateResult={handleNavigateSearchResult}
        onRebuildIndex={() => setIndexRebuildCounter((c) => c + 1)}
      />

      <MarkdownExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        projects={projects}
        docPages={docPages}
        selectedVersions={selectedVersions}
        singlePageTarget={exportSingleTarget}
        initialMode={exportModalMode}
      />

      <ThemeCustomizerModal
        open={themeModalOpen}
        onClose={() => setThemeModalOpen(false)}
        prefs={themePrefs}
        onChange={setThemePrefs}
      />

      <DocFeedbackModal
        open={feedbackModalOpen}
        onClose={() => setFeedbackModalOpen(false)}
        project={activeProject}
        doc={activeDoc}
        snapshot={activeSnapshot}
        existingFeedback={activePageFeedback}
        onSubmitFeedback={handleAddFeedback}
        onDeleteFeedback={handleDeleteFeedback}
      />

      <KeyboardShortcutsModal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
        onExecuteAction={handleExecuteShortcutAction}
      />

      <BookmarksCollectionsModal
        open={bookmarksModalState.open}
        initialCollectionId={bookmarksModalState.collectionId}
        store={bookmarkStore}
        onClose={() =>
          setBookmarksModalState((prev) => ({ ...prev, open: false }))
        }
        onNavigateBookmark={handleNavigateBookmark}
        onToggleItemCollection={(item, collectionId) =>
          handleToggleCollection(item, collectionId)
        }
        onRemoveBookmark={handleRemoveBookmark}
        onCreateCollection={(name, colorTag) =>
          handleCreateCollectionAndSave(name, colorTag)
        }
        onRenameCollection={handleRenameCollection}
        onDeleteCollection={handleDeleteCollection}
      />

      <PreferencesModal
        isOpen={preferencesOpen}
        preferences={desktopPreferences}
        onSave={(next) => {
          setDesktopPreferences(next);
          void savePreferences(next)
            .then((stored) => setDesktopPreferences(stored))
            .catch(() => {
              // Keep the in-session value if disk persistence is unavailable.
            });
        }}
        onClose={() => setPreferencesOpen(false)}
      />
    </div>
  );
}
