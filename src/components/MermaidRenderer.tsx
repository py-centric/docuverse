import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Crosshair,
  Hand,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Scan,
} from 'lucide-react';
import type { AccentTheme, DocPage, ProjectRepo } from '../types/docs';
import {
  DEFAULT_PAN_STEP,
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_PRESETS,
  clampZoom,
  computeAutoCenterViewport,
  computeFitViewport,
  computeSvgPointCenterViewport,
  nudgePan,
  stepZoom,
  zoomAroundPoint,
  type PanDirection,
  type PanOffset,
  type ViewportTransform,
} from '../utils/diagramViewport';
import {
  clampTooltipPosition,
  resolveMermaidNodeTooltip,
  type MermaidNodeTooltipInfo,
} from '../utils/diagramTooltips';
import { DiagramMiniMap, type MinimapNodeBox } from './DiagramMiniMap';

interface MermaidRendererProps {
  code: string;
  darkMode: boolean;
  accent: AccentTheme;
  title?: string;
  diagramKey?: string;
  compact?: boolean;
  docPages?: DocPage[];
  projects?: ProjectRepo[];
  selectedNodeLabel?: string | null;
  annotatedNodeKeys?: Set<string>;
  onNodeClick?: (label: string) => void;
}

const ACCENT_HEX: Record<
  AccentTheme,
  { light: string; dark: string; softLight: string; softDark: string }
> = {
  cobalt: { light: '#1d4ed8', dark: '#60a5fa', softLight: '#eff6ff', softDark: '#1e293b' },
  emerald: { light: '#047857', dark: '#34d399', softLight: '#ecfdf5', softDark: '#0f2922' },
  amber: { light: '#b45309', dark: '#fbbf24', softLight: '#fffbeb', softDark: '#292014' },
  contrast: { light: '#0f172a', dark: '#f8fafc', softLight: '#f1f5f9', softDark: '#1e293b' },
};

const INITIAL_VIEWPORT: ViewportTransform = { zoom: 1, pan: { x: 0, y: 0 } };

interface MermaidApi {
  initialize(options: unknown): void;
  render(id: string, code: string): Promise<{ svg: string }>;
}

// Lazily load the heavy Mermaid runtime (and its ELK layout dependency) only
// when a diagram is actually rendered, keeping the initial client bundle lean.
let mermaidModulePromise: Promise<MermaidApi> | null = null;
async function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidModulePromise) {
    mermaidModulePromise = import('mermaid').then(
      (module) =>
        ((module as { default?: unknown }).default ?? module) as MermaidApi,
    );
  }
  return mermaidModulePromise;
}

export function MermaidRenderer({
  code,
  darkMode,
  accent,
  title,
  diagramKey,
  compact = false,
  docPages = [],
  projects = [],
  selectedNodeLabel,
  annotatedNodeKeys,
  onNodeClick,
}: MermaidRendererProps) {
  const uniqueId = useId().replace(/:/g, '');
  const fitKey = diagramKey ?? title ?? 'default';
  const [renderedSvg, setRenderedSvg] = useState<{
    diagramKey: string;
    code: string;
    svg: string;
  } | null>(null);
  const svgMarkup = useMemo(() => {
    const raw = renderedSvg?.svg ?? '';
    if (!raw) return '';
    return DOMPurify.sanitize(raw, {
      USE_PROFILES: { svg: true, svgFilters: true },
      ADD_TAGS: ['foreignObject', 'style'],
      ADD_ATTR: [
        'style',
        'dominant-baseline',
        'text-anchor',
        'marker-start',
        'marker-end',
        'xmlns',
        'xmlns:xlink',
      ],
    });
  }, [renderedSvg?.svg]);
  const [error, setError] = useState<string | null>(null);
  const [viewport, setViewport] = useState<ViewportTransform>(INITIAL_VIEWPORT);
  const [isDragging, setIsDragging] = useState(false);
  const [isMinimapDragging, setIsMinimapDragging] = useState(false);
  const [isSmoothTransitioning, setIsSmoothTransitioning] = useState(false);
  const [selectedNodeKey, setSelectedNodeKey] = useState<string | null>(null);
  const [panLock, setPanLock] = useState(false);
  const [pulseEnabled, setPulseEnabled] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    info: MermaidNodeTooltipInfo;
    x: number;
    y: number;
    placement: 'above' | 'below';
  } | null>(null);
  const [minimapScene, setMinimapScene] = useState<{
    surfaceWidth: number;
    surfaceHeight: number;
    contentWidth: number;
    contentHeight: number;
    layerCenterOffset: PanOffset;
    nodes: MinimapNodeBox[];
  }>({
    surfaceWidth: 700,
    surfaceHeight: 520,
    contentWidth: 660,
    contentHeight: 360,
    layerCenterOffset: { x: 0, y: 0 },
    nodes: [],
  });

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const autoFittedKeyRef = useRef<string | null>(null);
  const userAdjustedRef = useRef(false);
  const tooltipCacheRef = useRef<Map<string, MermaidNodeTooltipInfo>>(new Map());
  const hoveredNodeElRef = useRef<Element | null>(null);
  const dragOriginRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);

  const triggerSmoothTransition = useCallback((durationMs: number = 540) => {
    setIsSmoothTransitioning(true);
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      setIsSmoothTransitioning(false);
      transitionTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  // Clear tooltip cache whenever diagram code or linked doc corpus changes
  useMemo(() => {
    tooltipCacheRef.current.clear();
  }, [code, docPages, projects]);

  // Reset pan & zoom smoothly whenever the user switches to a different diagram
  useEffect(() => {
    setViewport(INITIAL_VIEWPORT);
    setShowPresets(false);
    setHoveredTooltip(null);
    setSelectedNodeKey(null);
    setIsSmoothTransitioning(false);
    hoveredNodeElRef.current = null;
    autoFittedKeyRef.current = null;
    userAdjustedRef.current = false;
  }, [diagramKey]);

  // Clear selection highlight if parent dismisses the selected node inspector
  useEffect(() => {
    if (selectedNodeLabel === null) {
      setSelectedNodeKey(null);
    }
  }, [selectedNodeLabel]);

  // Sync smooth highlight classes, annotated badges, & mini-map layout onto rendered Mermaid SVG nodes
  useEffect(() => {
    const surface = surfaceRef.current;
    const container = contentRef.current;
    if (!container) return;

    const nodes = container.querySelectorAll('.node, .actor, g[id^="flowchart-"]');
    nodes.forEach((nodeEl) => {
      const nodeId = nodeEl.getAttribute('id');
      const nodeText = (nodeEl.textContent ?? '').replace(/\s+/g, ' ').trim();
      const normalizedText = nodeText.toLowerCase();
      const isMatch =
        selectedNodeKey !== null &&
        ((nodeId && nodeId === selectedNodeKey) ||
          (nodeText && nodeText === selectedNodeKey) ||
          (selectedNodeLabel && nodeText === selectedNodeLabel));
      const hasNote = Boolean(
        annotatedNodeKeys &&
          ((normalizedText && annotatedNodeKeys.has(normalizedText)) ||
            (nodeId && annotatedNodeKeys.has(nodeId.toLowerCase())))
      );

      if (isMatch) {
        nodeEl.classList.add('mermaid-node-selected');
        nodeEl.setAttribute('data-node-selected', 'true');
      } else {
        nodeEl.classList.remove('mermaid-node-selected');
        nodeEl.removeAttribute('data-node-selected');
      }

      if (hasNote) {
        nodeEl.classList.add('mermaid-node-annotated');
        nodeEl.setAttribute('data-node-annotated', 'true');
      } else {
        nodeEl.classList.remove('mermaid-node-annotated');
        nodeEl.removeAttribute('data-node-annotated');
      }
    });

    if (!surface || !svgMarkup) return;

    const measure = () => {
      const svgEl = container.querySelector('svg');
      if (!svgEl) return;
      const sw = surface.clientWidth;
      const sh = surface.clientHeight;
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (sw <= 0 || sh <= 0 || cw <= 0 || ch <= 0) return;

      const vb = svgEl.viewBox?.baseVal;
      const parsedMaxW = Number.parseFloat(svgEl.style.maxWidth || '');
      const unscaledSvgW =
        vb && vb.width > 0
          ? Number.isFinite(parsedMaxW) && parsedMaxW > 0
            ? Math.min(cw, parsedMaxW)
            : Math.min(cw, vb.width)
          : cw;
      const unscaledSvgH =
        vb && vb.width > 0 && vb.height > 0 ? unscaledSvgW * (vb.height / vb.width) : ch;
      const svgOffsetX = (cw - unscaledSvgW) / 2;
      const svgOffsetY = (ch - unscaledSvgH) / 2;

      const extractedNodes: MinimapNodeBox[] = [];
      const svgCtm =
        typeof svgEl.getScreenCTM === 'function' ? svgEl.getScreenCTM() : null;

      if (vb && vb.width > 0 && vb.height > 0 && svgCtm) {
        const scaleX = unscaledSvgW / vb.width;
        const scaleY = unscaledSvgH / vb.height;
        const svgInv = svgCtm.inverse();

        nodes.forEach((nodeEl, idx) => {
          const graphicsEl = nodeEl as unknown as SVGGraphicsElement;
          if (
            typeof graphicsEl.getBBox !== 'function' ||
            typeof graphicsEl.getScreenCTM !== 'function'
          ) {
            return;
          }
          try {
            const nodeCtm = graphicsEl.getScreenCTM();
            const bbox = graphicsEl.getBBox();
            if (!nodeCtm || bbox.width <= 0 || bbox.height <= 0) return;

            const rel = svgInv.multiply(nodeCtm);
            const p1x = rel.a * bbox.x + rel.c * bbox.y + rel.e;
            const p1y = rel.b * bbox.x + rel.d * bbox.y + rel.f;
            const p2x =
              rel.a * (bbox.x + bbox.width) + rel.c * (bbox.y + bbox.height) + rel.e;
            const p2y =
              rel.b * (bbox.x + bbox.width) + rel.d * (bbox.y + bbox.height) + rel.f;

            const minSvgX = Math.min(p1x, p2x);
            const minSvgY = Math.min(p1y, p2y);
            const nodeW = Math.abs(p2x - p1x);
            const nodeH = Math.abs(p2y - p1y);
            const nodeText = (nodeEl.textContent ?? '').replace(/\s+/g, ' ').trim();
            const nodeId = nodeEl.getAttribute('id') || `mmd-node-${idx}`;
            const normalizedText = nodeText.toLowerCase();

            extractedNodes.push({
              id: `${nodeId}-${idx}`,
              x: svgOffsetX + (minSvgX - vb.x) * scaleX,
              y: svgOffsetY + (minSvgY - vb.y) * scaleY,
              width: nodeW * scaleX,
              height: nodeH * scaleY,
              label: nodeText || nodeId,
              selected: nodeEl.classList.contains('mermaid-node-selected'),
              hasNote: Boolean(
                annotatedNodeKeys &&
                  ((normalizedText && annotatedNodeKeys.has(normalizedText)) ||
                    annotatedNodeKeys.has(nodeId.toLowerCase()))
              ),
            });
          } catch {
            // Skip hidden or non-measurable SVG groups
          }
        });
      }

      setMinimapScene({
        surfaceWidth: sw,
        surfaceHeight: sh,
        contentWidth: cw,
        contentHeight: ch,
        layerCenterOffset: {
          x: container.offsetLeft + container.offsetWidth / 2 - sw / 2,
          y: container.offsetTop + container.offsetHeight / 2 - sh / 2,
        },
        nodes: extractedNodes,
      });
    };

    const raf = window.requestAnimationFrame(measure);
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => {
        window.cancelAnimationFrame(raf);
        window.removeEventListener('resize', measure);
      };
    }

    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    observer.observe(container);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [svgMarkup, selectedNodeKey, selectedNodeLabel, annotatedNodeKeys, isExpanded]);

  // Escape exits fullscreen canvas expansion
  useEffect(() => {
    if (!isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded]);

  useEffect(() => {
    let active = true;
    const palette = ACCENT_HEX[accent];

    (async () => {
      const mermaid = await loadMermaid();
      if (!active) return;

      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        fontFamily: 'Public Sans, sans-serif',
        themeVariables: darkMode
          ? {
              darkMode: true,
              background: '#0f172a',
              primaryColor: palette.softDark,
              primaryTextColor: '#f1f5f9',
              primaryBorderColor: palette.dark,
              lineColor: '#94a3b8',
              secondaryColor: '#1e293b',
              tertiaryColor: '#111827',
              noteBkgColor: '#1e293b',
              noteTextColor: '#e2e8f0',
              noteBorderColor: '#334155',
              actorBkg: '#1e293b',
              actorBorder: palette.dark,
              actorTextColor: '#f8fafc',
              signalColor: '#cbd5e1',
              signalTextColor: '#f8fafc',
            }
          : {
              darkMode: false,
              background: '#ffffff',
              primaryColor: palette.softLight,
              primaryTextColor: '#0f172a',
              primaryBorderColor: palette.light,
              lineColor: '#475569',
              secondaryColor: '#f8fafc',
              tertiaryColor: '#f1f5f9',
              noteBkgColor: '#f8fafc',
              noteTextColor: '#0f172a',
              noteBorderColor: '#cbd5e1',
              actorBkg: '#f8fafc',
              actorBorder: palette.light,
              actorTextColor: '#0f172a',
              signalColor: '#334155',
              signalTextColor: '#0f172a',
            },
      });

      const renderId = `mmd_${uniqueId}_${Date.now()}`;
      const trimmedCode = code.trim();
      const targetDiagramKey = fitKey;
      mermaid
        .render(renderId, trimmedCode)
        .then(({ svg }) => {
          if (active) {
            setRenderedSvg({ diagramKey: targetDiagramKey, code: trimmedCode, svg });
            setError(null);
          }
        })
        .catch((err: unknown) => {
          if (active) {
            const msg =
              err instanceof Error ? err.message : 'Unable to parse Mermaid diagram syntax.';
            setError(msg);
          }
        });
    })();

    return () => {
      active = false;
    };
  }, [code, darkMode, accent, uniqueId, fitKey]);

  // Auto-fit oversized diagrams on initial load so large architectures are visible at a glance
  useEffect(() => {
    const trimmedCode = code.trim();
    if (
      !renderedSvg ||
      renderedSvg.diagramKey !== fitKey ||
      renderedSvg.code !== trimmedCode
    ) {
      return;
    }
    if (autoFittedKeyRef.current === fitKey) return;

    const frame = window.requestAnimationFrame(() => {
      if (userAdjustedRef.current) {
        autoFittedKeyRef.current = fitKey;
        return;
      }
      const surface = surfaceRef.current;
      const svgEl = contentRef.current?.querySelector('svg');
      if (!surface || !svgEl) return;

      const surfaceRect = surface.getBoundingClientRect();
      const svgRect = svgEl.getBoundingClientRect();
      const vb = svgEl.viewBox?.baseVal;
      const unscaledW = (vb && vb.width > 0 ? vb.width : svgRect.width) || 0;
      const unscaledH = (vb && vb.height > 0 ? vb.height : svgRect.height) || 0;

      if (
        unscaledW > surfaceRect.width - 48 ||
        unscaledH > surfaceRect.height - 72
      ) {
        const fitted = computeFitViewport(
          surfaceRect.width,
          surfaceRect.height,
          unscaledW,
          unscaledH,
          compact ? 36 : 56
        );
        setViewport({
          zoom: Math.min(1, fitted.zoom),
          pan: { x: 0, y: 0 },
        });
      }
      autoFittedKeyRef.current = fitKey;
    });

    return () => window.cancelAnimationFrame(frame);
  }, [renderedSvg, fitKey, code, compact]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleResetView = useCallback(() => {
    userAdjustedRef.current = true;
    triggerSmoothTransition(440);
    setViewport(INITIAL_VIEWPORT);
    setShowPresets(false);
  }, [triggerSmoothTransition]);

  const handleMinimapPanTo = useCallback(
    (pan: PanOffset, { immediate }: { immediate?: boolean }) => {
      userAdjustedRef.current = true;
      if (immediate) {
        setIsSmoothTransitioning(false);
      } else {
        triggerSmoothTransition(320);
      }
      setViewport((prev) => ({ ...prev, pan }));
    },
    [triggerSmoothTransition]
  );

  const handleCenterPan = useCallback(() => {
    userAdjustedRef.current = true;
    triggerSmoothTransition(440);
    setViewport((prev) => ({ ...prev, pan: { x: 0, y: 0 } }));
  }, [triggerSmoothTransition]);

  const handleZoomIn = useCallback(() => {
    userAdjustedRef.current = true;
    setViewport((prev) => ({ ...prev, zoom: stepZoom(prev.zoom, 'in') }));
  }, []);

  const handleZoomOut = useCallback(() => {
    userAdjustedRef.current = true;
    setViewport((prev) => ({ ...prev, zoom: stepZoom(prev.zoom, 'out') }));
  }, []);

  const handleZoomSet = useCallback((nextZoom: number) => {
    userAdjustedRef.current = true;
    setViewport((prev) => ({ ...prev, zoom: clampZoom(nextZoom) }));
    setShowPresets(false);
  }, []);

  const handlePanNudge = useCallback((direction: PanDirection) => {
    userAdjustedRef.current = true;
    setViewport((prev) => ({
      ...prev,
      pan: nudgePan(prev.pan, direction, DEFAULT_PAN_STEP),
    }));
  }, []);

  const handleFitToView = useCallback(() => {
    userAdjustedRef.current = true;
    const surface = surfaceRef.current;
    const svgEl = contentRef.current?.querySelector('svg');
    if (!surface || !svgEl) {
      triggerSmoothTransition(440);
      setViewport(INITIAL_VIEWPORT);
      return;
    }

    const surfaceRect = surface.getBoundingClientRect();
    const svgRect = svgEl.getBoundingClientRect();
    const currentZoom = viewport.zoom || 1;
    const unscaledW = svgRect.width / currentZoom || svgEl.viewBox.baseVal.width || 600;
    const unscaledH = svgRect.height / currentZoom || svgEl.viewBox.baseVal.height || 360;

    triggerSmoothTransition(440);
    setViewport(
      computeFitViewport(
        surfaceRect.width,
        surfaceRect.height,
        unscaledW,
        unscaledH,
        compact ? 32 : 52
      )
    );
    setShowPresets(false);
  }, [viewport.zoom, compact, triggerSmoothTransition]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // Allow Ctrl/Cmd+scroll (and trackpad pinch) everywhere; allow direct wheel zoom in expanded canvas
    if (!e.ctrlKey && !e.metaKey && !isExpanded) return;
    e.preventDefault();
    const surface = surfaceRef.current;
    if (!surface) return;

    const rect = surface.getBoundingClientRect();
    const focalOffset = {
      x: e.clientX - (rect.left + rect.width / 2),
      y: e.clientY - (rect.top + rect.height / 2),
    };
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setViewport((prev) => zoomAroundPoint(prev, prev.zoom * factor, focalOffset));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setShowPresets(false);
    setHoveredTooltip(null);
    setIsSmoothTransitioning(false);
    hoveredNodeElRef.current = null;
    dragOriginRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      panX: viewport.pan.x,
      panY: viewport.pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (origin) {
      const dx = e.clientX - origin.x;
      const dy = e.clientY - origin.y;
      if (!origin.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
        origin.moved = true;
        userAdjustedRef.current = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(origin.pointerId);
        } catch {
          // Ignore synthetic pointer events without an active pointerId
        }
      }
      if (origin.moved) {
        setViewport((prev) => ({
          ...prev,
          pan: {
            x: Math.round(origin.panX + dx),
            y: Math.round(origin.panY + dy),
          },
        }));
      }
      return;
    }

    // Hover tooltip detection for Mermaid architecture nodes and sequence actors
    const surface = surfaceRef.current;
    const target = e.target as Element | null;
    if (!surface || !target) return;

    const nodeEl = target.closest('.node, .actor, g[id^="flowchart-"]');
    if (!nodeEl || !contentRef.current?.contains(nodeEl)) {
      if (hoveredNodeElRef.current) {
        hoveredNodeElRef.current = null;
        setHoveredTooltip(null);
      }
      return;
    }

    if (hoveredNodeElRef.current === nodeEl) return;

    const rawText = (nodeEl.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!rawText) {
      hoveredNodeElRef.current = null;
      setHoveredTooltip(null);
      return;
    }

    hoveredNodeElRef.current = nodeEl;
    let info = tooltipCacheRef.current.get(rawText);
    if (!info) {
      info = resolveMermaidNodeTooltip(rawText, code, docPages, projects);
      tooltipCacheRef.current.set(rawText, info);
    }

    const surfaceRect = surface.getBoundingClientRect();
    const nodeRect = nodeEl.getBoundingClientRect();
    const anchorX = nodeRect.left - surfaceRect.left + nodeRect.width / 2;
    const anchorY = nodeRect.top - surfaceRect.top + nodeRect.height / 2;
    const pos = clampTooltipPosition(
      anchorX,
      anchorY,
      surfaceRect.width,
      surfaceRect.height,
      308,
      210,
      14
    );

    setHoveredTooltip({
      info,
      x: pos.x,
      y: pos.y,
      placement: pos.placement,
    });
  };

  const handlePointerLeave = () => {
    hoveredNodeElRef.current = null;
    setHoveredTooltip(null);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (origin) {
      try {
        if (e.currentTarget.hasPointerCapture(origin.pointerId)) {
          e.currentTarget.releasePointerCapture(origin.pointerId);
        }
      } catch {
        // Ignore if pointer capture is unavailable
      }
    }
    setIsDragging(false);
    // Keep moved flag briefly for click handler
    setTimeout(() => {
      dragOriginRef.current = null;
    }, 0);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (panLock || dragOriginRef.current?.moved) return;
    const target = e.target as Element | null;
    if (!target) return;
    const interactiveNode = target.closest(
      '.node, .actor, .cluster-label, g[id^="flowchart-"]'
    );
    if (!interactiveNode || !contentRef.current?.contains(interactiveNode)) return;
    const rawText = (interactiveNode.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!rawText) return;

    userAdjustedRef.current = true;
    const isSelectableNode = !interactiveNode.classList.contains('cluster-label');
    if (isSelectableNode) {
      setSelectedNodeKey(interactiveNode.getAttribute('id') || rawText);
    }

    const surface = surfaceRef.current;
    const layer = contentRef.current;
    const svgEl = layer?.querySelector('svg');
    if (surface && layer) {
      const surfaceRect = surface.getBoundingClientRect();
      const vb = svgEl?.viewBox?.baseVal;
      const graphicsEl = interactiveNode as unknown as SVGGraphicsElement;

      let centeredViaSvgPoint = false;
      if (
        svgEl &&
        vb &&
        vb.width > 0 &&
        vb.height > 0 &&
        typeof graphicsEl.getBBox === 'function' &&
        typeof svgEl.getScreenCTM === 'function' &&
        typeof graphicsEl.getScreenCTM === 'function'
      ) {
        try {
          const svgCtm = svgEl.getScreenCTM();
          const nodeCtm = graphicsEl.getScreenCTM();
          const bbox = graphicsEl.getBBox();
          if (svgCtm && nodeCtm && bbox.width > 0 && bbox.height > 0) {
            const relMatrix = svgCtm.inverse().multiply(nodeCtm);
            const localX = bbox.x + bbox.width / 2;
            const localY = bbox.y + bbox.height / 2;
            const svgX = relMatrix.a * localX + relMatrix.c * localY + relMatrix.e;
            const svgY = relMatrix.b * localX + relMatrix.d * localY + relMatrix.f;

            const parsedMaxW = Number.parseFloat(svgEl.style.maxWidth || '');
            const naturalW =
              Number.isFinite(parsedMaxW) && parsedMaxW > 0
                ? Math.min(layer.clientWidth || parsedMaxW, parsedMaxW)
                : Math.min(layer.clientWidth || vb.width, vb.width);
            const naturalH = naturalW * (vb.height / vb.width);

            const layerCenterOffset = {
              x: layer.offsetLeft + layer.offsetWidth / 2 - surface.clientWidth / 2,
              y: layer.offsetTop + layer.offsetHeight / 2 - surface.clientHeight / 2,
            };

            triggerSmoothTransition(540);
            setViewport((prev) =>
              computeSvgPointCenterViewport({
                current: prev,
                svgPoint: { x: svgX - vb.x, y: svgY - vb.y },
                viewBoxWidth: vb.width,
                viewBoxHeight: vb.height,
                svgWidth: naturalW,
                svgHeight: naturalH,
                layerCenterOffset,
                minFocusZoom: 1.15,
              })
            );
            centeredViaSvgPoint = true;
          }
        } catch {
          // Fall back to DOM rect auto-centering below
        }
      }

      if (!centeredViaSvgPoint) {
        const layerRect = layer.getBoundingClientRect();
        const nodeRect = interactiveNode.getBoundingClientRect();

        if (surfaceRect.width > 0 && nodeRect.width > 0) {
          triggerSmoothTransition(540);
          setViewport((prev) =>
            computeAutoCenterViewport({
              current: prev,
              surfaceCenter: {
                x: surfaceRect.left + surfaceRect.width / 2,
                y: surfaceRect.top + surfaceRect.height / 2,
              },
              layerCenter: {
                x: layerRect.left + layerRect.width / 2,
                y: layerRect.top + layerRect.height / 2,
              },
              nodeCenter: {
                x: nodeRect.left + nodeRect.width / 2,
                y: nodeRect.top + nodeRect.height / 2,
              },
              minFocusZoom: 1.15,
            })
          );
        }
      }
    }

    onNodeClick?.(rawText);
  };

  const handleSurfaceKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      handleZoomIn();
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      handleZoomOut();
    } else if (e.key === '0') {
      e.preventDefault();
      handleResetView();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      handleFitToView();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      handlePanNudge('up');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      handlePanNudge('down');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePanNudge('left');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handlePanNudge('right');
    }
  };

  const isModified =
    viewport.zoom !== 1 || viewport.pan.x !== 0 || viewport.pan.y !== 0;

  const stopCanvasPointer = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const viewerContent = (
    <div
      data-testid="mermaid-viewer-shell"
      data-expanded={isExpanded ? 'true' : 'false'}
      className={
        isExpanded
          ? 'fixed inset-4 sm:inset-6 z-50 rounded-[28px] glass-modal flex flex-col overflow-hidden'
          : 'rounded-[24px] glass-surface overflow-hidden'
      }
    >
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-white/[0.03] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {title ?? 'Mermaid Diagram'}
          </span>
          <span className="hidden lg:inline text-[11px] text-slate-500 dark:text-slate-400 truncate">
            · Hover nodes · Drag to pan · {isExpanded ? 'Scroll' : 'Ctrl+Scroll'} to zoom
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPulseEnabled((v) => !v)}
            aria-pressed={pulseEnabled}
            aria-label={pulseEnabled ? 'Disable subtle node pulse animation' : 'Enable subtle node pulse animation'}
            title={pulseEnabled ? 'Subtle node pulse active' : 'Enable subtle node pulse'}
            data-testid="mermaid-pulse-toggle"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
              pulseEnabled
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]'
                : 'glass-inset text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/10'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{pulseEnabled ? 'Pulse On' : 'Pulse Off'}</span>
          </button>

          {onNodeClick && (
            <button
              type="button"
              onClick={() => setPanLock((v) => !v)}
              aria-pressed={panLock}
              aria-label={panLock ? 'Disable pan-only mode' : 'Enable pan-only mode'}
              title={
                panLock
                  ? 'Pan-only mode active (clicks will not open nodes)'
                  : 'Lock to pan-only drag mode'
              }
              data-testid="mermaid-pan-lock"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                panLock
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                  : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{panLock ? 'Pan Locked' : 'Pan Mode'}</span>
            </button>
          )}

          {/* Quick Header Zoom Out / % / Zoom In / Reset Controls */}
          <div
            role="group"
            aria-label="Quick diagram zoom controls"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-full glass-inset"
          >
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={viewport.zoom <= MIN_ZOOM}
              aria-label="Zoom out"
              title="Zoom out (-)"
              data-testid="mermaid-header-zoom-out"
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span
              data-testid="mermaid-header-zoom-percent"
              className="px-1.5 text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 min-w-[42px] text-center"
            >
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={viewport.zoom >= MAX_ZOOM}
              aria-label="Zoom in"
              title="Zoom in (+)"
              data-testid="mermaid-header-zoom-in"
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetView}
            disabled={!isModified}
            aria-label="Reset view"
            title="Reset pan and zoom (0)"
            data-testid="mermaid-header-reset"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 glass-inset hover:bg-white/80 dark:hover:bg-white/10 disabled:opacity-40 rounded-full m3-interactive whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-label={isExpanded ? 'Exit expanded diagram view' : 'Expand diagram to fullscreen'}
            title={isExpanded ? 'Collapse view (Esc)' : 'Expand diagram canvas'}
            data-testid="mermaid-fullscreen-toggle"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 glass-inset hover:bg-white/80 dark:hover:bg-white/10 rounded-full m3-interactive whitespace-nowrap"
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Collapse</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Expand</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy Mermaid source"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 glass-inset hover:bg-white/80 dark:hover:bg-white/10 rounded-full m3-interactive whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Mermaid'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-5 text-sm text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/30">
          <p className="font-semibold mb-1">Mermaid syntax error</p>
          <pre className="text-xs font-mono whitespace-pre-wrap opacity-90">{error}</pre>
        </div>
      ) : (
        <div
          ref={surfaceRef}
          tabIndex={0}
          role="region"
          aria-label={`${title ?? 'Mermaid diagram'} interactive viewport. Use arrow keys to pan and plus or minus keys to zoom.`}
          data-testid="mermaid-diagram-surface"
          data-zoom={viewport.zoom}
          data-pan-x={viewport.pan.x}
          data-pan-y={viewport.pan.y}
          data-transitioning={isSmoothTransitioning ? 'true' : 'false'}
          data-selected-node={selectedNodeKey ?? ''}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onClick={handleCanvasClick}
          onKeyDown={handleSurfaceKeyDown}
          onScroll={(e) => {
            if (e.currentTarget.scrollLeft !== 0) e.currentTarget.scrollLeft = 0;
            if (e.currentTarget.scrollTop !== 0) e.currentTarget.scrollTop = 0;
          }}
          className={`relative overflow-hidden select-none diagram-dot-grid focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          } ${
            isExpanded
              ? 'flex-1 min-h-0 flex items-center justify-center p-8'
              : compact
              ? 'h-[380px] p-4 flex items-center justify-center'
              : 'h-[520px] p-6 flex items-center justify-center'
          }`}
        >
          {/* Transformed Mermaid Vector Layer */}
          <div
            ref={contentRef}
            data-testid="mermaid-transform-layer"
            data-pulse={pulseEnabled ? 'on' : 'off'}
            className={`mermaid-container w-full ${
              onNodeClick && !panLock ? 'mermaid-interactive' : ''
            } ${pulseEnabled ? 'mermaid-pulse-active' : ''} ${
              selectedNodeKey ? 'mermaid-has-selection' : ''
            } ${
              isDragging || isMinimapDragging || !userAdjustedRef.current
                ? ''
                : isSmoothTransitioning
                ? 'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
                : 'transition-transform duration-150 ease-out'
            } origin-center will-change-transform`}
            style={{
              transform: `translate3d(${viewport.pan.x}px, ${viewport.pan.y}px, 0) scale(${viewport.zoom})`,
            }}
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />

          {/* Interactive Mini-Map Navigator */}
          {svgMarkup && (
            <DiagramMiniMap
              surfaceWidth={minimapScene.surfaceWidth}
              surfaceHeight={minimapScene.surfaceHeight}
              contentWidth={minimapScene.contentWidth}
              contentHeight={minimapScene.contentHeight}
              layerCenterOffset={minimapScene.layerCenterOffset}
              viewport={viewport}
              nodes={minimapScene.nodes}
              onPanTo={handleMinimapPanTo}
              onDragStateChange={setIsMinimapDragging}
              onResetView={handleResetView}
              testIdPrefix="mermaid"
              compact={compact}
            />
          )}

          {/* Interactive Floating Node Tooltip */}
          {hoveredTooltip && !isDragging && (
            <div
              role="tooltip"
              data-testid="mermaid-node-tooltip"
              style={{ left: hoveredTooltip.x, top: hoveredTooltip.y }}
              className="pointer-events-none absolute z-30 w-[308px] rounded-[20px] glass-modal p-3.5 shadow-xl border border-slate-200/80 dark:border-white/15 space-y-2.5 text-left"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                    {hoveredTooltip.info.role}
                  </p>
                  <h4
                    data-testid="mermaid-tooltip-title"
                    className="text-xs font-extrabold text-slate-900 dark:text-slate-100 leading-snug mt-0.5"
                  >
                    {hoveredTooltip.info.label}
                  </h4>
                </div>
                {hoveredTooltip.info.matchedDoc && (
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    {hoveredTooltip.info.matchedDoc.version}
                  </span>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3">
                {hoveredTooltip.info.summary}
              </p>

              {(hoveredTooltip.info.incoming.length > 0 ||
                hoveredTooltip.info.outgoing.length > 0) && (
                <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 space-y-1 text-[11px]">
                  {hoveredTooltip.info.incoming.slice(0, 2).map((conn, idx) => (
                    <div
                      key={`in-${idx}`}
                      className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300"
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <ArrowDownLeft className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">{conn.peerLabel}</span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[120px]">
                        {conn.edgeLabel}
                      </span>
                    </div>
                  ))}
                  {hoveredTooltip.info.outgoing.slice(0, 2).map((conn, idx) => (
                    <div
                      key={`out-${idx}`}
                      className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300"
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <ArrowUpRight className="w-3 h-3 text-[var(--accent)] shrink-0" />
                        <span className="truncate">{conn.peerLabel}</span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[120px]">
                        {conn.edgeLabel}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1.5 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                {hoveredTooltip.info.matchedDoc ? (
                  <span className="inline-flex items-center gap-1 truncate font-medium text-slate-700 dark:text-slate-200">
                    <BookOpen className="w-3 h-3 text-[var(--accent)] shrink-0" />
                    <span className="truncate">
                      {hoveredTooltip.info.matchedDoc.projectName} · {hoveredTooltip.info.matchedDoc.title}
                    </span>
                  </span>
                ) : (
                  <span className="font-mono tabular-nums">
                    {hoveredTooltip.info.incoming.length} in · {hoveredTooltip.info.outgoing.length} out
                  </span>
                )}
                {onNodeClick && !panLock && (
                  <span className="shrink-0 font-semibold text-[var(--accent)]">Click to inspect</span>
                )}
              </div>
            </div>
          )}

          {/* Floating Bottom-Left Directional Pan Pad */}
          <div
            data-testid="mermaid-pan-controls"
            onPointerDown={stopCanvasPointer}
            onClick={stopCanvasPointer}
            className="print-hide absolute bottom-3 left-3 z-20 flex items-end gap-2"
          >
            <div
              role="group"
              aria-label="Pan diagram controls"
              className="grid grid-cols-3 gap-0.5 p-1 rounded-2xl glass-topbar shadow-md"
            >
              <span aria-hidden="true" />
              <button
                type="button"
                onClick={() => handlePanNudge('up')}
                aria-label="Pan diagram up"
                data-testid="mermaid-pan-up"
                className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-slate-900 dark:hover:text-white m3-interactive"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <span aria-hidden="true" />

              <button
                type="button"
                onClick={() => handlePanNudge('left')}
                aria-label="Pan diagram left"
                data-testid="mermaid-pan-left"
                className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-slate-900 dark:hover:text-white m3-interactive"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCenterPan}
                aria-label="Center diagram pan"
                title="Center pan offset"
                data-testid="mermaid-pan-center"
                className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-[var(--accent)] m3-interactive"
              >
                <Crosshair className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handlePanNudge('right')}
                aria-label="Pan diagram right"
                data-testid="mermaid-pan-right"
                className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-slate-900 dark:hover:text-white m3-interactive"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <span aria-hidden="true" />
              <button
                type="button"
                onClick={() => handlePanNudge('down')}
                aria-label="Pan diagram down"
                data-testid="mermaid-pan-down"
                className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-slate-900 dark:hover:text-white m3-interactive"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <span aria-hidden="true" />
            </div>

            {(viewport.pan.x !== 0 || viewport.pan.y !== 0) && (
              <span
                data-testid="mermaid-pan-readout"
                className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full glass-topbar text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300"
              >
                X {viewport.pan.x} · Y {viewport.pan.y}
              </span>
            )}
          </div>

          {/* Floating Bottom-Right Zoom & Fit Dock */}
          <div
            data-testid="mermaid-zoom-controls"
            onPointerDown={stopCanvasPointer}
            onClick={stopCanvasPointer}
            className="print-hide absolute bottom-3 right-3 z-20 flex flex-col items-end gap-1.5"
          >
            {showPresets && (
              <div
                role="menu"
                aria-label="Zoom presets"
                className="flex items-center gap-1 p-1 rounded-full glass-modal shadow-lg"
              >
                {ZOOM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    role="menuitem"
                    onClick={() => handleZoomSet(preset)}
                    className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded-full m3-interactive ${
                      Math.abs(viewport.zoom - preset) < 0.02
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/10'
                    }`}
                  >
                    {Math.round(preset * 100)}%
                  </button>
                ))}
              </div>
            )}

            <div
              role="group"
              aria-label="Zoom diagram controls"
              className="flex items-center gap-1 px-2 py-1.5 rounded-full glass-topbar shadow-md"
            >
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={viewport.zoom <= MIN_ZOOM}
                aria-label="Zoom out diagram"
                title="Zoom out (-)"
                data-testid="mermaid-zoom-out"
                className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <input
                type="range"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.05}
                value={viewport.zoom}
                onChange={(e) => handleZoomSet(Number(e.target.value))}
                aria-label="Diagram zoom level"
                data-testid="mermaid-zoom-slider"
                className="hidden sm:block w-20 h-1.5 accent-[var(--accent)] cursor-pointer"
              />

              <button
                type="button"
                onClick={handleZoomIn}
                disabled={viewport.zoom >= MAX_ZOOM}
                aria-label="Zoom in diagram"
                title="Zoom in (+)"
                data-testid="mermaid-zoom-in"
                className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowPresets((v) => !v)}
                aria-expanded={showPresets}
                aria-label={`Current zoom ${Math.round(viewport.zoom * 100)} percent. Toggle zoom presets`}
                data-testid="mermaid-zoom-percent"
                className="px-2 py-1 text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 hover:text-[var(--accent)] rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 min-w-[46px] text-center m3-interactive"
              >
                {Math.round(viewport.zoom * 100)}%
              </button>

              <span className="h-4 w-px bg-slate-300/70 dark:bg-white/15 mx-0.5" aria-hidden="true" />

              <button
                type="button"
                onClick={handleFitToView}
                aria-label="Fit diagram to viewport"
                title="Fit to viewport (F)"
                data-testid="mermaid-fit-view"
                className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-[var(--accent)] m3-interactive"
              >
                <Scan className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleResetView}
                disabled={!isModified}
                aria-label="Reset diagram pan and zoom"
                title="Reset view (0)"
                data-testid="mermaid-reset-view"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isExpanded) {
    return (
      <>
        <div
          className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-xs"
          onClick={() => setIsExpanded(false)}
          aria-hidden="true"
        />
        {viewerContent}
      </>
    );
  }

  return viewerContent;
}
