import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Code2,
  Columns2,
  Copy,
  Download,
  FileText,
  Highlighter,
  History,
  LayoutPanelLeft,
  Link2,
  ListTree,
  Maximize,
  MessageSquarePlus,
  Pause,
  Play,
  Printer,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  AccentTheme,
  CargoSymbolItem,
  CodeTab,
  CrossRefTarget,
  DocFeedbackItem,
  DocLayoutType,
  DocPage,
  ProjectRepo,
  TocHeadingItem,
} from '../types/docs';
import {
  buildDocSpeechScript,
  calculateReadingTime,
  classifyDocumentLength,
  computeReadingProgress,
  computeRemainingReadingTime,
  extractTocHeadingsFromElements,
  extractTocHeadingsFromSnapshot,
  matchDiagramNodeToDoc,
  summarizeSnapshotContent,
  type BacklinkItem,
} from '../utils/docUtils';
import { MermaidRenderer } from './MermaidRenderer';
import {
  BookmarkCollectionPicker,
  type BookmarkControllerProps,
} from './BookmarkControls';

interface DocumentationViewProps {
  projects: ProjectRepo[];
  allDocs: DocPage[];
  activeProject: ProjectRepo;
  activeVersion: string;
  activeDoc: DocPage;
  projectDocs: DocPage[];
  backlinks: BacklinkItem[];
  pageFeedback: DocFeedbackItem[];
  layout: DocLayoutType;
  darkMode: boolean;
  accent: AccentTheme;
  bookmarkController: BookmarkControllerProps;
  onSelectDoc: (docId: string) => void;
  onChangeVersion: (projectId: string, version: string) => void;
  onChangeLayout: (layout: DocLayoutType) => void;
  onNavigateRef: (targetDocId: string, targetProjectId: string, targetVersion: string) => void;
  onOpenExportSingle: (page: DocPage, version: string) => void;
  onOpenPdfPreview: (page: DocPage, version: string) => void;
  onOpenFeedback: () => void;
  onOpenGitForDoc: (projectId: string) => void;
}

const ENGINE_LABELS: Record<string, string> = {
  zensical: 'Zensical Markdown',
  cargo: 'Cargo Docs (rustdoc)',
  sphinx: 'Sphinx (reStructuredText)',
  openapi: 'OpenAPI 3.1',
};

function MarkdownBlock({ markdown }: { markdown: string }) {
  const html = useMemo(() => {
    if (!markdown.trim()) return '';
    const raw = marked.parse(markdown, { async: false }) as string;
    return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
  }, [markdown]);

  if (!html) return null;
  return (
    <div
      className="doc-markdown text-slate-700 dark:text-slate-300"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function CodeTabBlock({ tabs }: { tabs: CodeTab[] }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const current = tabs[selectedIdx] ?? tabs[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(current.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="my-4 rounded-[20px] glass-inset overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-white/[0.03]">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Code language tabs">
          {tabs.map((tab, idx) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={idx === selectedIdx}
              onClick={() => setSelectedIdx(idx)}
              className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap shrink-0 ${
                idx === selectedIdx
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${current.label} snippet`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 m3-interactive whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-4 text-[13px] leading-relaxed font-mono overflow-x-auto text-slate-800 dark:text-slate-200">
        <code>{current.code}</code>
      </pre>
    </div>
  );
}

function CargoSymbolBlock({ symbol }: { symbol: CargoSymbolItem }) {
  const [showSource, setShowSource] = useState(false);

  return (
    <div className="my-4 rounded-[22px] glass-inset overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white/40 dark:bg-white/[0.03]">
        <code className="text-[13px] font-mono font-medium text-slate-900 dark:text-slate-100 break-all">
          {symbol.signature}
        </code>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 shrink-0">
          <span>{symbol.stability}</span>
          {symbol.featureFlag && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{symbol.featureFlag}</span>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="text-xs font-mono font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            {showSource ? '[hide src]' : '[src]'}
          </button>
        </div>
      </div>
      <div className="p-4 space-y-3">
        <p className="text-sm text-slate-700 dark:text-slate-300">{symbol.description}</p>
        {symbol.methods && symbol.methods.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Implementations & Methods
            </h4>
            {symbol.methods.map((method) => (
              <div key={method.signature} className="space-y-0.5">
                <code className="block text-[13px] font-mono text-slate-900 dark:text-slate-100">
                  {method.signature}
                </code>
                <p className="text-xs text-slate-600 dark:text-slate-400">{method.summary}</p>
              </div>
            ))}
          </div>
        )}
        {showSource && (
          <pre className="p-3.5 rounded bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 text-xs font-mono overflow-x-auto text-slate-800 dark:text-slate-200">
            <code>{symbol.sourceSnippet}</code>
          </pre>
        )}
      </div>
    </div>
  );
}

export function DocumentationView({
  projects,
  allDocs,
  activeProject,
  activeVersion,
  activeDoc,
  projectDocs,
  backlinks,
  pageFeedback,
  layout,
  darkMode,
  accent,
  bookmarkController,
  onSelectDoc,
  onChangeVersion,
  onChangeLayout,
  onNavigateRef,
  onOpenExportSingle,
  onOpenPdfPreview,
  onOpenFeedback,
  onOpenGitForDoc,
}: DocumentationViewProps) {
  const [viewMode, setViewMode] = useState<'rendered' | 'source'>('rendered');
  const [previewRef, setPreviewRef] = useState<CrossRefTarget | null>(null);
  const [readingProgress, setReadingProgress] = useState(0);
  const [tocHeadings, setTocHeadings] = useState<TocHeadingItem[]>([]);
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const [speechState, setSpeechState] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [speechSegmentIndex, setSpeechSegmentIndex] = useState<number>(0);
  const [speechRate, setSpeechRate] = useState<number>(1);
  const [speechUnsupported, setSpeechUnsupported] = useState<boolean>(false);
  const [readingWpm, setReadingWpm] = useState<number>(200);
  const articleRef = useRef<HTMLElement | null>(null);
  const docContentRef = useRef<HTMLDivElement | null>(null);
  const speechSessionRef = useRef<number>(0);
  const speechTimerRef = useRef<number | null>(null);

  const clearSpeechTimer = () => {
    if (speechTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(speechTimerRef.current);
      speechTimerRef.current = null;
    }
  };

  const snapshot =
    activeDoc.snapshots[activeVersion] ??
    activeDoc.snapshots[activeProject.latestVersion] ??
    Object.values(activeDoc.snapshots)[0];

  const isOlderVersion = activeVersion !== activeProject.latestVersion;
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  // Calculate estimated reading time & length breakdown dynamically from active snapshot prose
  const readingTime = useMemo(
    () => calculateReadingTime(snapshot, readingWpm),
    [snapshot, readingWpm]
  );
  const contentSummary = useMemo(() => summarizeSnapshotContent(snapshot), [snapshot]);
  const lengthTier = useMemo(
    () => classifyDocumentLength(readingTime.wordCount, contentSummary),
    [readingTime.wordCount, contentSummary]
  );
  const remainingTimeLabel = useMemo(
    () => computeRemainingReadingTime(readingTime.minutes, readingProgress),
    [readingTime.minutes, readingProgress]
  );

  // Build structured spoken script for Web Speech API narration
  const speechScript = useMemo(
    () => buildDocSpeechScript(activeDoc.title, activeProject.name, snapshot),
    [activeDoc.title, activeProject.name, snapshot]
  );

  // Stop any active speech synthesis when switching documents, versions, or unmounting
  useEffect(() => {
    speechSessionRef.current += 1;
    clearSpeechTimer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }
    setSpeechState('idle');
    setSpeechSegmentIndex(0);
    return () => {
      speechSessionRef.current += 1;
      clearSpeechTimer();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore synthesis cancel errors
        }
      }
    };
  }, [activeDoc.id, activeVersion]);

  const speakSegmentAt = (index: number, rate: number) => {
    const segment = speechScript.segments[index];
    if (!segment) {
      clearSpeechTimer();
      setSpeechState('idle');
      setSpeechSegmentIndex(0);
      return;
    }

    speechSessionRef.current += 1;
    const sessionId = speechSessionRef.current;
    clearSpeechTimer();

    setSpeechSegmentIndex(index);
    setSpeechState('speaking');
    setSpeechUnsupported(false);

    const advanceToNextSegment = () => {
      if (speechSessionRef.current !== sessionId) return;
      clearSpeechTimer();
      const nextIdx = index + 1;
      if (nextIdx < speechScript.segments.length) {
        setSpeechSegmentIndex(nextIdx);
        speakSegmentAt(nextIdx, rate);
      } else {
        setSpeechState('idle');
        setSpeechSegmentIndex(0);
      }
    };

    const scheduleFallbackTimer = () => {
      if (typeof window === 'undefined' || speechSessionRef.current !== sessionId) return;
      clearSpeechTimer();
      const words = Math.max(12, segment.text.trim().split(/\s+/).length);
      const durationMs = Math.max(4500, Math.round((words / (200 * rate)) * 60000));
      speechTimerRef.current = window.setTimeout(advanceToNextSegment, durationMs);
    };

    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>).__lastSpokenUtterance = {
        id: segment.id,
        label: segment.label,
        text: segment.text,
        rate,
      };
    }

    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      scheduleFallbackTimer();
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }

    const startedAt = Date.now();
    const utterance = new SpeechSynthesisUtterance(segment.text);
    utterance.rate = rate;
    utterance.lang = 'en-US';

    utterance.onend = () => {
      if (speechSessionRef.current !== sessionId) return;
      if (Date.now() - startedAt < 120) {
        // Headless browser without audio/TTS daemon ended immediately; keep narration active with word-rate timer
        scheduleFallbackTimer();
        return;
      }
      advanceToNextSegment();
    };

    utterance.onerror = () => {
      if (speechSessionRef.current !== sessionId) return;
      // Keep narration bar interactive when OS TTS voice synthesizer is unavailable
      scheduleFallbackTimer();
    };

    try {
      window.speechSynthesis.speak(utterance);
      // Also guard in case speak() neither starts nor fires events in headless environments
      const words = Math.max(12, segment.text.trim().split(/\s+/).length);
      const maxGuardMs = Math.max(5000, Math.round((words / (180 * rate)) * 60000));
      speechTimerRef.current = window.setTimeout(advanceToNextSegment, maxGuardMs);
    } catch {
      scheduleFallbackTimer();
    }
  };

  const handleToggleListen = () => {
    if (speechState === 'idle') {
      speakSegmentAt(0, speechRate);
      return;
    }

    if (speechState === 'speaking') {
      clearSpeechTimer();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.pause();
        } catch {
          // Fallback if pause not supported
        }
      }
      setSpeechState('paused');
    } else if (speechState === 'paused') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // Fallback
        }
      }
      setSpeechState('speaking');
      const segment = speechScript.segments[speechSegmentIndex];
      if (segment && typeof window !== 'undefined') {
        const sessionId = speechSessionRef.current;
        const words = Math.max(12, segment.text.trim().split(/\s+/).length);
        const durationMs = Math.max(4500, Math.round((words / (200 * speechRate)) * 60000));
        clearSpeechTimer();
        speechTimerRef.current = window.setTimeout(() => {
          if (speechSessionRef.current !== sessionId) return;
          const nextIdx = speechSegmentIndex + 1;
          if (nextIdx < speechScript.segments.length) {
            speakSegmentAt(nextIdx, speechRate);
          } else {
            setSpeechState('idle');
            setSpeechSegmentIndex(0);
          }
        }, durationMs);
      }
    }
  };

  const handleStopListen = () => {
    speechSessionRef.current += 1;
    clearSpeechTimer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel error
      }
    }
    setSpeechState('idle');
    setSpeechSegmentIndex(0);
  };

  const handleChangeSpeechRate = (nextRate: number) => {
    setSpeechRate(nextRate);
    if (speechState === 'speaking' || speechState === 'paused') {
      speakSegmentAt(speechSegmentIndex, nextRate);
    }
  };

  // Auto-extract all H2 and H3 headings directly from the rendered document body
  useEffect(() => {
    if (viewMode === 'source' || !docContentRef.current) {
      const fallback = extractTocHeadingsFromSnapshot(snapshot);
      setTocHeadings(fallback);
      setActiveHeadingId(fallback[0]?.id ?? '');
      return;
    }

    const headingElements = Array.from(
      docContentRef.current.querySelectorAll<HTMLHeadingElement>('h2, h3')
    );
    const extracted = extractTocHeadingsFromElements(headingElements);

    // Ensure every extracted heading element carries its resolved anchor ID for smooth scrolling
    let idx = 0;
    for (const el of headingElements) {
      const text = (el.textContent ?? '').trim();
      if (!text) continue;
      const item = extracted[idx];
      if (item && el.id !== item.id) {
        el.id = item.id;
      }
      idx += 1;
    }

    setTocHeadings(extracted);
    setActiveHeadingId(extracted[0]?.id ?? '');
  }, [activeDoc.id, activeVersion, layout, viewMode, snapshot]);

  // Track visual reading progress and active TOC heading based on scroll position
  useEffect(() => {
    const updateScrollState = () => {
      const el = articleRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const articleTop = rect.top + window.scrollY;
        const pct = computeReadingProgress(
          window.scrollY,
          articleTop,
          el.offsetHeight,
          window.innerHeight
        );
        setReadingProgress(pct);
      }

      if (viewMode === 'rendered' && tocHeadings.length > 0) {
        const offsetPx = 148;
        let currentId = tocHeadings[0].id;
        for (const item of tocHeadings) {
          const target = document.getElementById(item.id);
          if (!target) continue;
          if (target.getBoundingClientRect().top <= offsetPx) {
            currentId = item.id;
          } else {
            break;
          }
        }
        setActiveHeadingId(currentId);
      }
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [activeDoc.id, activeVersion, layout, viewMode, tocHeadings]);

  const handleJumpToHeading = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    if (viewMode === 'source') {
      setViewMode('rendered');
      requestAnimationFrame(() => {
        const target = document.getElementById(id);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    setActiveHeadingId(id);
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', `#${id}`);
    }
  };

  const handleInlineDiagramNodeClick = (label: string) => {
    const matched = matchDiagramNodeToDoc(label, allDocs);
    if (matched) {
      const targetProj = projectMap.get(matched.projectId);
      onNavigateRef(
        matched.id,
        matched.projectId,
        targetProj?.latestVersion ?? activeVersion
      );
    }
  };

  // Collect code/diagram/symbol artifacts for Split Code two-pane layout
  const splitArtifacts = snapshot.sections.flatMap((section) => {
    const items: { key: string; heading: string; element: React.ReactNode }[] = [];
    if (section.codeTabs?.length) {
      items.push({
        key: `${section.id}-code`,
        heading: section.heading,
        element: <CodeTabBlock tabs={section.codeTabs} />,
      });
    }
    if (section.cargoSymbols?.length) {
      section.cargoSymbols.forEach((sym) =>
        items.push({
          key: `${section.id}-${sym.signature}`,
          heading: `${section.heading} · ${sym.kind}`,
          element: <CargoSymbolBlock symbol={sym} />,
        })
      );
    }
    if (section.mermaidCode) {
      items.push({
        key: `${section.id}-mermaid`,
        heading: section.mermaidTitle ?? section.heading,
        element: (
          <MermaidRenderer
            code={section.mermaidCode}
            darkMode={darkMode}
            accent={accent}
            title={section.mermaidTitle}
            docPages={allDocs}
            projects={projects}
            onNodeClick={handleInlineDiagramNodeClick}
          />
        ),
      });
    }
    return items;
  });

  const gridClassName =
    layout === 'standard'
      ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px] gap-6 items-start'
      : layout === 'split'
      ? 'w-full grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-stretch'
      : 'w-full max-w-[94%] mx-auto';

  return (
    <div data-layout-mode={layout}>
      {/* Visual Reading Progress Indicator anchored cleanly beneath the floating glass top bar */}
      <div
        role="progressbar"
        aria-label="Document reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={readingProgress}
        data-testid="reading-progress-bar"
        className="sticky top-[74px] z-20 mb-4 h-1.5 rounded-full glass-inset overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-[transform] duration-100 ease-out origin-left"
          style={{ transform: `scaleX(${readingProgress / 100})` }}
        />
      </div>

      {/* Material 3 Expressive Liquid Glass Document Controls Strip */}
      <div
        data-testid="doc-controls-strip"
        className="print-hide flex flex-wrap items-center justify-between gap-3 px-4 py-3 mb-6 rounded-[24px] glass-surface"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {ENGINE_LABELS[activeDoc.engine]}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{activeDoc.path}</span>
          <span aria-hidden="true">·</span>
          <span
            className="tabular-nums"
            title={`Calculated from ${readingTime.wordCount} words at ${readingTime.wpm} WPM`}
          >
            {readingTime.label}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[var(--accent)] font-semibold">
            {readingProgress}% read
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Layout Type Selector */}
          <div
            role="group"
            aria-label="Documentation layout type"
            className="inline-flex items-center p-1 rounded-full glass-inset"
          >
            {(
              [
                { id: 'standard', label: 'Standard', icon: LayoutPanelLeft },
                { id: 'split', label: 'Split', icon: Columns2 },
                { id: 'focused', label: 'Focused', icon: Maximize },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={layout === opt.id}
                  onClick={() => onChangeLayout(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                    layout === opt.id
                      ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Version Switcher */}
          <label className="sr-only" htmlFor="doc-version-select">
            Documentation Version
          </label>
          <select
            id="doc-version-select"
            value={activeVersion}
            onChange={(e) => onChangeVersion(activeProject.id, e.target.value)}
            className="px-3.5 py-1.5 text-xs font-mono tabular-nums glass-inset rounded-full text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          >
            {activeProject.versions.map((ver) => (
              <option key={ver.version} value={ver.version}>
                {ver.version}{' '}
                {ver.status === 'latest'
                  ? '(Latest)'
                  : ver.status === 'deprecated'
                  ? '(Deprecated)'
                  : ''}
              </option>
            ))}
          </select>

          {/* Rendered / Raw Source Switch */}
          <div className="inline-flex items-center p-1 rounded-full glass-inset">
            <button
              type="button"
              onClick={() => setViewMode('rendered')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                viewMode === 'rendered'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Rendered
            </button>
            <button
              type="button"
              onClick={() => setViewMode('source')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                viewMode === 'source'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Source (.{snapshot.rawFormat})
            </button>
          </div>

          {/* Web Speech API Listen Button */}
          <button
            type="button"
            data-testid="listen-doc-button"
            aria-label={
              speechState === 'speaking'
                ? 'Pause reading documentation aloud'
                : speechState === 'paused'
                ? 'Resume reading documentation aloud'
                : 'Listen to documentation page aloud'
            }
            aria-pressed={speechState !== 'idle'}
            onClick={handleToggleListen}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
              speechState !== 'idle'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
            }`}
          >
            {speechState === 'speaking' ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pause
              </>
            ) : speechState === 'paused' ? (
              <>
                <Play className="w-3.5 h-3.5" />
                Resume
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                Listen
              </>
            )}
          </button>

          {/* Bookmark Documentation Page to Collection */}
          <BookmarkCollectionPicker
            item={{
              kind: 'doc',
              targetId: activeDoc.id,
              projectId: activeProject.id,
              projectName: activeProject.name,
              version: activeVersion,
              title: activeDoc.title,
              subtitle: `${activeProject.name} · ${activeVersion}`,
            }}
            {...bookmarkController}
          />

          <button
            type="button"
            onClick={onOpenFeedback}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)] hover:opacity-90 m3-interactive whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            Suggest Edit{pageFeedback.length > 0 ? ` (${pageFeedback.length})` : ''}
          </button>

          <button
            type="button"
            onClick={() => onOpenExportSingle(activeDoc, snapshot.version)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export .md
          </button>

          <button
            type="button"
            data-testid="open-pdf-preview-button"
            aria-label="Open interactive PDF reader preview and annotation toolbar"
            onClick={() => onOpenPdfPreview(activeDoc, snapshot.version)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
          >
            <Highlighter className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            PDF Review
          </button>

          <button
            type="button"
            data-testid="print-doc-button"
            aria-label="Print documentation page"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Active Web Speech API Narration Control Bar */}
      {(speechState !== 'idle' || speechUnsupported) && (
        <div
          role="region"
          aria-label="Audio narration controls"
          data-testid="speech-narration-bar"
          className="print-hide mb-6 px-4 py-3 rounded-[22px] glass-surface flex flex-wrap items-center justify-between gap-3"
        >
          {speechUnsupported ? (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Web Speech API synthesis is not available in this browser environment.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Volume2 className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {speechState === 'paused' ? 'Narration Paused' : 'Reading Aloud'}
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span
                  data-testid="speech-current-segment"
                  className="text-slate-700 dark:text-slate-200 font-medium"
                >
                  {speechScript.segments[speechSegmentIndex]?.label ?? activeDoc.title}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  (Section {speechSegmentIndex + 1} of {speechScript.segments.length})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Section Jump Selector for Audio Narration */}
                <label htmlFor="speech-segment-select" className="sr-only">
                  Jump to spoken section
                </label>
                <select
                  id="speech-segment-select"
                  data-testid="speech-segment-select"
                  value={speechSegmentIndex}
                  onChange={(e) => speakSegmentAt(Number(e.target.value), speechRate)}
                  className="px-3 py-1 text-xs rounded-full glass-inset text-slate-800 dark:text-slate-100 focus:outline-none"
                >
                  {speechScript.segments.map((seg, idx) => (
                    <option key={seg.id} value={idx}>
                      {idx + 1}. {seg.label}
                    </option>
                  ))}
                </select>

                {/* Playback Speed Selector */}
                <div
                  role="group"
                  aria-label="Speech playback speed"
                  className="inline-flex items-center p-0.5 rounded-full glass-inset"
                >
                  {[1, 1.25, 1.5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      data-testid={`speech-rate-${r}`}
                      aria-pressed={speechRate === r}
                      onClick={() => handleChangeSpeechRate(r)}
                      className={`px-2.5 py-0.5 text-[11px] font-mono font-semibold rounded-full m3-interactive ${
                        speechRate === r
                          ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="speech-pause-resume-button"
                  onClick={handleToggleListen}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-full glass-inset text-slate-800 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive"
                >
                  {speechState === 'paused' ? (
                    <>
                      <Play className="w-3 h-3" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="w-3 h-3" />
                      Pause
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="speech-stop-button"
                  onClick={handleStopListen}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-full glass-inset text-red-700 dark:text-red-300 hover:bg-red-500/10 m3-interactive"
                >
                  <Square className="w-3 h-3" />
                  Stop
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Main Adaptive Layout Container */}
      <div className={gridClassName}>
        {/* Main Document Glass Sheet */}
        <article
          ref={articleRef}
          data-testid="doc-article"
          className="min-w-0 rounded-[28px] glass-surface p-6 sm:p-8"
        >
          {/* Version Drift Notice */}
          {(isOlderVersion || snapshot.versionNotice) && (
            <div
              role="status"
              className="mb-6 px-4 py-3 rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/75 dark:bg-amber-950/35 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-xs text-amber-900 dark:text-amber-200">
                {snapshot.versionNotice ??
                  `Viewing ${activeProject.name} ${activeVersion}. A newer release (${activeProject.latestVersion}) is available.`}
              </p>
              {isOlderVersion && (
                <button
                  type="button"
                  onClick={() => onChangeVersion(activeProject.id, activeProject.latestVersion)}
                  className="text-xs font-semibold text-amber-900 dark:text-amber-200 underline underline-offset-2 hover:opacity-80 whitespace-nowrap"
                >
                  Switch to {activeProject.latestVersion}
                </button>
              )}
            </div>
          )}

          {/* Document Header & Metadata */}
          <header className="mb-7">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-2">
              <span>{activeProject.name}</span>
              <span aria-hidden="true">/</span>
              <span>{activeDoc.category}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Updated {snapshot.updatedAt}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">commit {snapshot.commitSha}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-slate-900 dark:text-slate-50">
              {activeDoc.title}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-none">
              {snapshot.summary}
            </p>

            {/* Calculated Reading Time & Document Length Indicator Bar */}
            <div
              data-testid="article-header-reading-bar"
              className="mt-5 px-4 py-3 rounded-[20px] glass-inset flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <span
                  data-testid="reading-time-estimate"
                  className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-50 tabular-nums"
                >
                  <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span>{readingTime.label}</span>
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span className="font-semibold text-[var(--accent)]">{lengthTier}</span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span
                  data-testid="reading-time-breakdown"
                  className="text-slate-600 dark:text-slate-300 tabular-nums"
                >
                  {readingTime.wordCount.toLocaleString()} words · {contentSummary.sectionCount}{' '}
                  {contentSummary.sectionCount === 1 ? 'section' : 'sections'}
                  {contentSummary.codeBlockCount > 0
                    ? ` · ${contentSummary.codeBlockCount} code ${
                        contentSummary.codeBlockCount === 1 ? 'example' : 'examples'
                      }`
                    : ''}
                  {contentSummary.diagramCount > 0
                    ? ` · ${contentSummary.diagramCount} ${
                        contentSummary.diagramCount === 1 ? 'diagram' : 'diagrams'
                      }`
                    : ''}
                </span>
                {readingProgress > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span
                      data-testid="reading-time-remaining"
                      className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
                    >
                      {remainingTimeLabel}
                    </span>
                  </>
                )}
              </div>

              <div className="print-hide flex items-center gap-2 shrink-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Pace:</span>
                <div
                  role="group"
                  aria-label="Reading speed in words per minute"
                  className="inline-flex items-center p-0.5 rounded-full bg-white/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10"
                >
                  {[150, 200, 250].map((wpmOption) => (
                    <button
                      key={wpmOption}
                      type="button"
                      data-testid={`reading-wpm-${wpmOption}`}
                      aria-pressed={readingWpm === wpmOption}
                      onClick={() => setReadingWpm(wpmOption)}
                      className={`px-2 py-0.5 text-[11px] font-mono tabular-nums font-semibold rounded-full m3-interactive whitespace-nowrap ${
                        readingWpm === wpmOption
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {wpmOption} wpm
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </header>

          {/* Compact inline Table of Contents jump list when right sidebar is hidden (Split / Focused modes) */}
          {layout !== 'standard' && tocHeadings.length > 0 && (
            <nav
              aria-label="In-page table of contents"
              data-testid="toc-inline"
              className="mb-7 p-4 rounded-[20px] glass-inset"
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <ListTree className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                  Table of contents
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {tocHeadings.length} headings
                </span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {tocHeadings.map((item) => {
                  const isActive = activeHeadingId === item.id;
                  return (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        onClick={(e) => handleJumpToHeading(e, item.id)}
                        aria-current={isActive ? 'location' : undefined}
                        className={`block truncate rounded-full text-xs m3-interactive ${
                          item.level === 3 ? 'pl-6 pr-3 py-1' : 'px-3 py-1.5 font-medium'
                        } ${
                          isActive
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {item.text}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}

          {/* Module Switcher Strip when project has multiple docs */}
          {projectDocs.length > 1 && (
            <div
              data-testid="doc-module-switcher"
              className="print-hide mb-7 pb-5 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center gap-2"
            >
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                Modules in {activeProject.name}:
              </span>
              {projectDocs.map((doc) => {
                const docSnap =
                  doc.snapshots[activeVersion] ??
                  doc.snapshots[activeProject.latestVersion] ??
                  Object.values(doc.snapshots)[0];
                const docEst = calculateReadingTime(docSnap, readingWpm);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onSelectDoc(doc.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-full border m3-interactive whitespace-nowrap ${
                      doc.id === activeDoc.id
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-slate-200/70 dark:border-white/10 glass-inset text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10'
                    }`}
                  >
                    <span>{doc.title}</span>
                    <span className="font-mono text-[11px] font-normal tabular-nums opacity-75">
                      {docEst.minutes} min
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Rendered vs Raw Source */}
          {viewMode === 'source' ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50 dark:bg-[#0d1424]">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono">{activeDoc.path}</span>
                <span>{ENGINE_LABELS[activeDoc.engine]} Source</span>
              </div>
              <pre className="p-5 text-[13px] leading-relaxed font-mono overflow-x-auto text-slate-800 dark:text-slate-200">
                <code>{snapshot.rawSource}</code>
              </pre>
            </div>
          ) : (
            <div ref={docContentRef} className="doc-prose space-y-10">
              {snapshot.sections.map((section) => {
                const sectionRefs = (section.inlineRefs ?? [])
                  .map((id) => activeDoc.outboundRefs.find((r) => r.refId === id))
                  .filter((r): r is CrossRefTarget => Boolean(r));

                return (
                  <section key={section.id} className="space-y-4">
                    <h2
                      id={section.id}
                      className="scroll-mt-24 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100"
                    >
                      {section.heading}
                    </h2>
                    <MarkdownBlock markdown={section.body} />

                    {section.subsections && section.subsections.length > 0 && (
                      <div className="space-y-5 pt-1">
                        {section.subsections.map((sub) => (
                          <div key={sub.id} className="space-y-1.5">
                            <h3
                              id={sub.id}
                              className="scroll-mt-24 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100"
                            >
                              {sub.heading}
                            </h3>
                            <MarkdownBlock markdown={sub.body} />
                          </div>
                        ))}
                      </div>
                    )}

                    {section.admonition && (
                      <div
                        className={`my-5 px-4 py-3.5 rounded-lg border text-sm ${
                          section.admonition.kind === 'warning' ||
                          section.admonition.kind === 'deprecated'
                            ? 'border-amber-300/80 dark:border-amber-700/60 bg-amber-50/60 dark:bg-amber-950/25 text-amber-950 dark:text-amber-100'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <p className="font-semibold text-xs mb-1">{section.admonition.title}</p>
                        <p className="text-sm opacity-90">{section.admonition.body}</p>
                      </div>
                    )}

                    {/* Cargo Docs (inline in standard/focused; moved to right companion pane in split mode) */}
                    {layout !== 'split' &&
                      section.cargoSymbols?.map((sym) => (
                        <CargoSymbolBlock key={sym.signature} symbol={sym} />
                      ))}

                    {/* Sphinx Autodoc Members */}
                    {section.sphinxMembers?.map((member) => (
                      <div
                        key={member.qualifiedName}
                        className="my-5 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#0f172a]"
                      >
                        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <code className="text-[13px] font-mono font-semibold text-slate-900 dark:text-slate-100 break-all">
                              <span className="text-[var(--accent)] mr-1.5">
                                {member.directive}
                              </span>
                              {member.qualifiedName}
                              <span className="font-normal text-slate-600 dark:text-slate-400">
                                {member.signature}
                              </span>
                            </code>
                            {member.intersphinxRef && (
                              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                                {member.intersphinxRef}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="p-4 space-y-4">
                          <p className="text-sm text-slate-700 dark:text-slate-300">
                            {member.summary}
                          </p>
                          {member.params.length > 0 && (
                            <div>
                              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                                Parameters
                              </h4>
                              <dl className="space-y-2 text-sm">
                                {member.params.map((p) => (
                                  <div
                                    key={p.name}
                                    className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1"
                                  >
                                    <dt className="font-mono text-xs text-slate-900 dark:text-slate-100">
                                      {p.name}{' '}
                                      <span className="text-slate-500 dark:text-slate-400">
                                        ({p.type})
                                      </span>
                                    </dt>
                                    <dd className="text-xs text-slate-600 dark:text-slate-400">
                                      {p.description}
                                    </dd>
                                  </div>
                                ))}
                              </dl>
                            </div>
                          )}
                          {member.returns && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                              <span className="font-semibold text-slate-500 dark:text-slate-400 mr-2">
                                Returns:
                              </span>
                              <code className="font-mono text-slate-900 dark:text-slate-100 mr-1.5">
                                {member.returns.type}
                              </code>
                              <span className="text-slate-600 dark:text-slate-400">
                                -- {member.returns.description}
                              </span>
                            </div>
                          )}
                          {member.raises && member.raises.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                              <span className="font-semibold text-slate-500 dark:text-slate-400 mr-2">
                                Raises:
                              </span>
                              {member.raises.map((r) => (
                                <span key={r.type} className="text-slate-600 dark:text-slate-400">
                                  <code className="font-mono text-red-700 dark:text-red-400 mr-1">
                                    {r.type}
                                  </code>
                                  {r.description}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Code Tabs (inline in standard/focused; moved to right pane in split mode) */}
                    {layout !== 'split' && section.codeTabs && section.codeTabs.length > 0 && (
                      <CodeTabBlock tabs={section.codeTabs} />
                    )}

                    {/* Inline Interactive Mermaid Diagram */}
                    {layout !== 'split' && section.mermaidCode && (
                      <div className="my-5">
                        <MermaidRenderer
                          code={section.mermaidCode}
                          darkMode={darkMode}
                          accent={accent}
                          title={section.mermaidTitle}
                          compact
                          docPages={allDocs}
                          projects={projects}
                          onNodeClick={handleInlineDiagramNodeClick}
                        />
                      </div>
                    )}

                    {/* Resolved Inline Cross-References */}
                    {sectionRefs.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">
                          Linked references:
                        </span>
                        {sectionRefs.map((ref) => (
                          <button
                            key={ref.refId}
                            type="button"
                            onMouseEnter={() => setPreviewRef(ref)}
                            onFocus={() => setPreviewRef(ref)}
                            onClick={() =>
                              onNavigateRef(ref.targetDocId, ref.targetProjectId, ref.targetVersion)
                            }
                            className="inline-flex items-center gap-1 font-mono text-[var(--accent)] hover:underline whitespace-nowrap"
                          >
                            <Link2 className="w-3 h-3" />
                            {ref.label}
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}

          {/* Focused Mode Inline Cross-References Summary */}
          {layout === 'focused' && (
            <section className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                  Cross-references ({activeDoc.outboundRefs.length})
                </h3>
                <ul className="space-y-2">
                  {activeDoc.outboundRefs.map((ref) => (
                    <li key={ref.refId}>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateRef(ref.targetDocId, ref.targetProjectId, ref.targetVersion)
                        }
                        className="text-xs font-mono text-[var(--accent)] hover:underline"
                      >
                        {ref.label} ({ref.targetVersion})
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
                  Referenced by ({backlinks.length})
                </h3>
                <ul className="space-y-2">
                  {backlinks.map((bl) => {
                    const srcProj = projectMap.get(bl.sourceProjectId);
                    return (
                      <li key={`${bl.sourceDocId}-${bl.syntax}`}>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateRef(
                              bl.sourceDocId,
                              bl.sourceProjectId,
                              srcProj?.latestVersion ?? 'v1.2.0'
                            )
                          }
                          className="text-xs text-slate-700 dark:text-slate-300 hover:text-[var(--accent)]"
                        >
                          {bl.sourceTitle} ({srcProj?.name})
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}

          {/* Footer actions for page */}
          <div
            data-testid="doc-footer-actions"
            className="print-hide mt-12 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span>Maintainers: {activeProject.maintainers.join(', ')}</span>
              <span aria-hidden="true">·</span>
              <span>Synced {activeProject.lastSyncedAt}</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenFeedback}
                className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 hover:text-[var(--accent)] transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                Report issue or suggest edit
              </button>
              </div>
          </div>
        </article>

        {/* Split Code Companion Column */}
        {layout === 'split' && (
          <aside
            aria-label="Split layout code and interactive diagrams"
            className="xl:sticky xl:top-20 xl:h-[calc(100dvh-6rem)] xl:min-h-[calc(100dvh-6rem)] xl:overflow-y-auto flex flex-col gap-5 rounded-[28px] glass-surface p-6"
          >
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Code, Schemas & Interactive Diagrams
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Side-by-side companion pane synced to {activeDoc.title} ({snapshot.version}).
              </p>
            </div>

            {splitArtifacts.length > 0 ? (
              <div className="flex-1 flex flex-col gap-5">
                {splitArtifacts.map((item) => (
                  <div key={item.key} className="flex-1 flex flex-col min-h-[360px]">
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1.5">
                      {item.heading}
                    </p>
                    <div className="flex-1 flex flex-col">{item.element}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex-1 flex flex-col rounded-[20px] glass-inset overflow-hidden">
                <div className="px-4 py-2 border-b border-slate-200/60 dark:border-white/10 text-xs font-mono text-slate-500 dark:text-slate-400">
                  {activeDoc.path}
                </div>
                <pre className="flex-1 p-4 text-xs font-mono overflow-x-auto overflow-y-auto text-slate-800 dark:text-slate-200">
                  <code>{snapshot.rawSource}</code>
                </pre>
              </div>
            )}

            {/* Quick Cross-References inside Split Rail */}
            <div className="pt-4 border-t border-slate-200/60 dark:border-white/10">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Cross-references ({activeDoc.outboundRefs.length})
              </h4>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {activeDoc.outboundRefs.map((ref) => (
                  <button
                    key={ref.refId}
                    type="button"
                    onClick={() =>
                      onNavigateRef(ref.targetDocId, ref.targetProjectId, ref.targetVersion)
                    }
                    className="text-xs font-mono text-[var(--accent)] hover:underline"
                  >
                    {ref.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}

        {/* Standard Mode Right Contextual Rail: On This Page + Cross-References & Backlinks */}
        {layout === 'standard' && (
          <aside
            aria-label="Page outline and cross-references"
            className="xl:sticky xl:top-24 space-y-6 rounded-[26px] glass-surface p-5"
          >
            {/* Auto-Generated Table of Contents (H2 & H3) */}
            <nav aria-label="Table of contents" data-testid="toc-sidebar">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <ListTree className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                  Table of contents
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {tocHeadings.length}
                </span>
              </div>
              {tocHeadings.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No headings found in this document.
                </p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {tocHeadings.map((item) => {
                    const isActive = activeHeadingId === item.id;
                    return (
                      <li key={item.id} data-heading-level={item.level}>
                        <a
                          href={`#${item.id}`}
                          onClick={(e) => handleJumpToHeading(e, item.id)}
                          aria-current={isActive ? 'location' : undefined}
                          title={item.text}
                          className={`block truncate rounded-full m3-interactive ${
                            item.level === 3
                              ? 'pl-6 pr-3 py-1 text-[11.5px]'
                              : 'px-3 py-1.5 font-medium'
                          } ${
                            isActive
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                              : item.level === 3
                              ? 'text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-slate-100'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {item.text}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </nav>

            {/* Cross-Reference Inspector Preview */}
            {previewRef && (
              <div className="p-3.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <span>{previewRef.targetEngine}</span>
                  <span>{previewRef.targetVersion}</span>
                </div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono break-all">
                  {previewRef.label}
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300">{previewRef.summary}</p>
                <button
                  type="button"
                  onClick={() =>
                    onNavigateRef(
                      previewRef.targetDocId,
                      previewRef.targetProjectId,
                      previewRef.targetVersion
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline pt-1"
                >
                  Open target module
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Outbound Cross-References */}
            <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Cross-references ({activeDoc.outboundRefs.length})
              </h3>
              {activeDoc.outboundRefs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No outbound cross-references declared on this page.
                </p>
              ) : (
                <ul className="space-y-3">
                  {activeDoc.outboundRefs.map((ref) => {
                    const targetProj = projectMap.get(ref.targetProjectId);
                    return (
                      <li key={ref.refId}>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateRef(ref.targetDocId, ref.targetProjectId, ref.targetVersion)
                          }
                          onMouseEnter={() => setPreviewRef(ref)}
                          className="w-full text-left group"
                        >
                          <span className="block text-xs font-mono font-medium text-slate-800 dark:text-slate-200 group-hover:text-[var(--accent)] break-all">
                            {ref.label}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {targetProj?.name ?? ref.targetProjectId} · {ref.targetEngine} ·{' '}
                            {ref.targetVersion}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Incoming Backlinks */}
            <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Referenced by ({backlinks.length})
              </h3>
              {backlinks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No incoming references recorded yet.
                </p>
              ) : (
                <ul className="space-y-3">
                  {backlinks.map((bl) => {
                    const srcProj = projectMap.get(bl.sourceProjectId);
                    return (
                      <li key={`${bl.sourceDocId}-${bl.syntax}`}>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateRef(
                              bl.sourceDocId,
                              bl.sourceProjectId,
                              srcProj?.latestVersion ?? 'v1.2.0'
                            )
                          }
                          className="w-full text-left group"
                        >
                          <span className="block text-xs font-medium text-slate-800 dark:text-slate-200 group-hover:text-[var(--accent)]">
                            {bl.sourceTitle}
                          </span>
                          <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {srcProj?.name} · {bl.syntax}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
