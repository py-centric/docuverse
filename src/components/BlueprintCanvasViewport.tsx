import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Hand,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Scan,
} from 'lucide-react';
import {
  DEFAULT_PAN_STEP,
  INITIAL_VIEWPORT_TRANSFORM,
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_PRESETS,
  clampZoom,
  computeFitViewport,
  computeSvgPointCenterViewport,
  formatZoomPercent,
  isViewportModified,
  nudgePan,
  resetViewport,
  stepZoom,
  zoomAroundPoint,
  type PanDirection,
  type PanOffset,
  type ViewportTransform,
} from '../utils/diagramViewport';
import {
  DiagramMiniMap,
  type MinimapEdgeSegment,
  type MinimapNodeBox,
} from './DiagramMiniMap';

export interface BlueprintFocusRequest {
  nodeId: string;
  svgPoint: PanOffset;
  seq: number;
  minFocusZoom?: number;
}

export interface BlueprintMinimapSpec {
  viewBox: { x: number; y: number; width: number; height: number };
  nodes: MinimapNodeBox[];
  edges?: MinimapEdgeSegment[];
}

interface BlueprintCanvasViewportProps {
  title?: string;
  svgRef: RefObject<SVGSVGElement | null>;
  focusRequest?: BlueprintFocusRequest | null;
  minimapSpec?: BlueprintMinimapSpec;
  children: (interactionGuard: { shouldIgnoreNodeClick: () => boolean }) => ReactNode;
}

export function BlueprintCanvasViewport({
  title = 'Interactive Architecture Topology',
  svgRef,
  focusRequest = null,
  minimapSpec,
  children,
}: BlueprintCanvasViewportProps) {
  const [viewport, setViewport] = useState<ViewportTransform>(INITIAL_VIEWPORT_TRANSFORM);
  const [isDragging, setIsDragging] = useState(false);
  const [isMinimapDragging, setIsMinimapDragging] = useState(false);
  const [isSmoothTransitioning, setIsSmoothTransitioning] = useState(false);
  const [panLock, setPanLock] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [surfaceMetrics, setSurfaceMetrics] = useState<{
    surfaceWidth: number;
    surfaceHeight: number;
    contentWidth: number;
    contentHeight: number;
    layerCenterOffset: PanOffset;
  }>({
    surfaceWidth: 800,
    surfaceHeight: 440,
    contentWidth: 760,
    contentHeight: 325,
    layerCenterOffset: { x: 0, y: 0 },
  });

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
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

  useEffect(() => {
    const surface = surfaceRef.current;
    const layer = layerRef.current;
    if (!surface || !layer) return;

    const measure = () => {
      const sw = surface.clientWidth;
      const sh = surface.clientHeight;
      const cw = layer.clientWidth;
      const ch = layer.clientHeight;
      if (sw <= 0 || sh <= 0 || cw <= 0 || ch <= 0) return;

      setSurfaceMetrics({
        surfaceWidth: sw,
        surfaceHeight: sh,
        contentWidth: cw,
        contentHeight: ch,
        layerCenterOffset: {
          x: layer.offsetLeft + layer.offsetWidth / 2 - sw / 2,
          y: layer.offsetTop + layer.offsetHeight / 2 - sh / 2,
        },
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
    observer.observe(layer);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [isExpanded, minimapSpec]);

  // Smoothly pan & zoom to center the clicked/selected blueprint node
  useEffect(() => {
    if (!focusRequest) return;
    const surface = surfaceRef.current;
    const layer = layerRef.current;
    const svgEl = svgRef.current;
    if (!surface || !layer || !svgEl) return;

    const surfaceWidth = surface.clientWidth;
    const surfaceHeight = surface.clientHeight;
    if (surfaceWidth <= 0 || surfaceHeight <= 0) return;

    const vb = svgEl.viewBox?.baseVal;
    const vbW = vb && vb.width > 0 ? vb.width : 1080;
    const vbH = vb && vb.height > 0 ? vb.height : 462;
    const naturalW = layer.clientWidth || svgEl.clientWidth || surfaceWidth;
    const naturalH = layer.clientHeight || naturalW * (vbH / vbW);

    const layerCenterOffset = {
      x: layer.offsetLeft + layer.offsetWidth / 2 - surfaceWidth / 2,
      y: layer.offsetTop + layer.offsetHeight / 2 - surfaceHeight / 2,
    };

    triggerSmoothTransition(540);
    setViewport((prev) =>
      computeSvgPointCenterViewport({
        current: prev,
        svgPoint: {
          x: focusRequest.svgPoint.x - (vb?.x ?? 0),
          y: focusRequest.svgPoint.y - (vb?.y ?? 0),
        },
        viewBoxWidth: vbW,
        viewBoxHeight: vbH,
        svgWidth: naturalW,
        svgHeight: naturalH,
        layerCenterOffset,
        minFocusZoom: focusRequest.minFocusZoom ?? 1.15,
      })
    );
  }, [focusRequest, svgRef, triggerSmoothTransition]);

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

  const handleResetView = useCallback(() => {
    triggerSmoothTransition(440);
    setViewport(resetViewport());
    setShowPresets(false);
  }, [triggerSmoothTransition]);

  const handleMinimapPanTo = useCallback(
    (pan: PanOffset, { immediate }: { immediate?: boolean }) => {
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
    triggerSmoothTransition(440);
    setViewport((prev) => ({ ...prev, pan: { x: 0, y: 0 } }));
  }, [triggerSmoothTransition]);

  const handleZoomIn = useCallback(() => {
    setViewport((prev) => ({ ...prev, zoom: stepZoom(prev.zoom, 'in') }));
  }, []);

  const handleZoomOut = useCallback(() => {
    setViewport((prev) => ({ ...prev, zoom: stepZoom(prev.zoom, 'out') }));
  }, []);

  const handleZoomSet = useCallback((nextZoom: number) => {
    setViewport((prev) => ({ ...prev, zoom: clampZoom(nextZoom) }));
    setShowPresets(false);
  }, []);

  const handlePanNudge = useCallback((direction: PanDirection) => {
    setViewport((prev) => ({
      ...prev,
      pan: nudgePan(prev.pan, direction, DEFAULT_PAN_STEP),
    }));
  }, []);

  const handleFitToView = useCallback(() => {
    const surface = surfaceRef.current;
    const svgEl = svgRef.current;
    if (!surface || !svgEl) {
      triggerSmoothTransition(440);
      setViewport(resetViewport());
      return;
    }

    const surfaceRect = surface.getBoundingClientRect();
    const vb = svgEl.viewBox?.baseVal;
    const svgRect = svgEl.getBoundingClientRect();
    const currentZoom = viewport.zoom || 1;
    const unscaledW = (vb && vb.width > 0 ? vb.width : svgRect.width / currentZoom) || 1080;
    const unscaledH = (vb && vb.height > 0 ? vb.height : svgRect.height / currentZoom) || 330;

    triggerSmoothTransition(440);
    setViewport(
      computeFitViewport(surfaceRect.width, surfaceRect.height, unscaledW, unscaledH, 44)
    );
    setShowPresets(false);
  }, [svgRef, viewport.zoom, triggerSmoothTransition]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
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
    setIsSmoothTransitioning(false);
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
    if (!origin) return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (!origin.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      origin.moved = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(origin.pointerId);
      } catch {
        // Ignore synthetic events without active pointer capture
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
    window.setTimeout(() => {
      dragOriginRef.current = null;
    }, 0);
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

  const shouldIgnoreNodeClick = useCallback(() => {
    return panLock || Boolean(dragOriginRef.current?.moved);
  }, [panLock]);

  const modified = isViewportModified(viewport);

  const stopCanvasPointer = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const content = (
    <div
      data-testid="blueprint-canvas-shell"
      data-expanded={isExpanded ? 'true' : 'false'}
      className={
        isExpanded
          ? 'fixed inset-4 sm:inset-6 z-50 rounded-[28px] glass-modal flex flex-col overflow-hidden'
          : 'rounded-[28px] glass-surface overflow-hidden'
      }
    >
      {/* Top Canvas Pan / Zoom / Reset Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-white/[0.03] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
            {title}
          </span>
          <span className="hidden lg:inline text-[11px] text-slate-500 dark:text-slate-400 truncate">
            · Drag to pan · {isExpanded ? 'Scroll' : 'Ctrl+Scroll'} to zoom · Click node to inspect
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPanLock((v) => !v)}
            aria-pressed={panLock}
            aria-label={panLock ? 'Disable pan-only mode' : 'Enable pan-only mode'}
            data-testid="canvas-pan-lock"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
              panLock
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                : 'glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{panLock ? 'Pan Locked' : 'Pan'}</span>
          </button>

          <div
            role="group"
            aria-label="Canvas quick zoom controls"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-full glass-inset"
          >
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={viewport.zoom <= MIN_ZOOM}
              aria-label="Zoom out canvas"
              title="Zoom out (-)"
              data-testid="canvas-header-zoom-out"
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span
              data-testid="canvas-header-zoom-percent"
              className="px-2 text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 min-w-[46px] text-center"
            >
              {formatZoomPercent(viewport.zoom)}
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={viewport.zoom >= MAX_ZOOM}
              aria-label="Zoom in canvas"
              title="Zoom in (+)"
              data-testid="canvas-header-zoom-in"
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetView}
            disabled={!modified}
            aria-label="Reset canvas pan and zoom"
            title="Reset pan and zoom (0)"
            data-testid="canvas-header-reset"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 disabled:opacity-40 m3-interactive whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-label={isExpanded ? 'Exit expanded canvas view' : 'Expand canvas to fullscreen'}
            data-testid="canvas-fullscreen-toggle"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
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
        </div>
      </div>

      {/* Interactive Pan & Zoom Viewport Surface */}
      <div
        ref={surfaceRef}
        tabIndex={0}
        role="region"
        aria-label={`${title} interactive viewport. Use arrow keys to pan and plus or minus keys to zoom.`}
        data-testid="blueprint-canvas-surface"
        data-zoom={viewport.zoom}
        data-pan-x={viewport.pan.x}
        data-pan-y={viewport.pan.y}
        data-transitioning={isSmoothTransitioning ? 'true' : 'false'}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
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
            : 'min-h-[480px] px-6 pt-5 pb-24 flex items-center justify-center'
        }`}
      >
        <div
          ref={layerRef}
          data-testid="blueprint-transform-layer"
          className={`w-full ${
            isDragging || isMinimapDragging
              ? ''
              : isSmoothTransitioning
              ? 'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
              : 'transition-transform duration-150 ease-out'
          } origin-center will-change-transform`}
          style={{
            transform: `translate3d(${viewport.pan.x}px, ${viewport.pan.y}px, 0) scale(${viewport.zoom})`,
          }}
        >
          {children({ shouldIgnoreNodeClick })}
        </div>

        {/* Interactive Mini-Map Navigator */}
        {minimapSpec && minimapSpec.viewBox.width > 0 && minimapSpec.viewBox.height > 0 && (
          <DiagramMiniMap
            surfaceWidth={surfaceMetrics.surfaceWidth}
            surfaceHeight={surfaceMetrics.surfaceHeight}
            contentWidth={surfaceMetrics.contentWidth}
            contentHeight={surfaceMetrics.contentHeight}
            layerCenterOffset={surfaceMetrics.layerCenterOffset}
            viewport={viewport}
            nodes={minimapSpec.nodes.map((node) => {
              const sx = surfaceMetrics.contentWidth / minimapSpec.viewBox.width;
              const sy = surfaceMetrics.contentHeight / minimapSpec.viewBox.height;
              return {
                ...node,
                x: (node.x - minimapSpec.viewBox.x) * sx,
                y: (node.y - minimapSpec.viewBox.y) * sy,
                width: node.width * sx,
                height: node.height * sy,
              };
            })}
            edges={(minimapSpec.edges ?? []).map((edge) => {
              const sx = surfaceMetrics.contentWidth / minimapSpec.viewBox.width;
              const sy = surfaceMetrics.contentHeight / minimapSpec.viewBox.height;
              return {
                ...edge,
                x1: (edge.x1 - minimapSpec.viewBox.x) * sx,
                y1: (edge.y1 - minimapSpec.viewBox.y) * sy,
                x2: (edge.x2 - minimapSpec.viewBox.x) * sx,
                y2: (edge.y2 - minimapSpec.viewBox.y) * sy,
              };
            })}
            onPanTo={handleMinimapPanTo}
            onDragStateChange={setIsMinimapDragging}
            onResetView={handleResetView}
            testIdPrefix="canvas"
          />
        )}

        {/* Floating Bottom-Left Directional Pan Pad */}
        <div
          data-testid="canvas-pan-controls"
          onPointerDown={stopCanvasPointer}
          onClick={stopCanvasPointer}
          className="print-hide absolute bottom-3 left-3 z-20 flex items-end gap-2"
        >
          <div
            role="group"
            aria-label="Pan canvas controls"
            className="grid grid-cols-3 gap-0.5 p-1 rounded-2xl glass-topbar shadow-md"
          >
            <span aria-hidden="true" />
            <button
              type="button"
              onClick={() => handlePanNudge('up')}
              aria-label="Pan canvas up"
              data-testid="canvas-pan-up"
              className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-slate-900 dark:hover:text-white m3-interactive"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <span aria-hidden="true" />

            <button
              type="button"
              onClick={() => handlePanNudge('left')}
              aria-label="Pan canvas left"
              data-testid="canvas-pan-left"
              className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-slate-900 dark:hover:text-white m3-interactive"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCenterPan}
              aria-label="Center canvas pan"
              title="Center pan offset"
              data-testid="canvas-pan-center"
              className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-[var(--accent)] m3-interactive"
            >
              <Crosshair className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handlePanNudge('right')}
              aria-label="Pan canvas right"
              data-testid="canvas-pan-right"
              className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-slate-900 dark:hover:text-white m3-interactive"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <span aria-hidden="true" />
            <button
              type="button"
              onClick={() => handlePanNudge('down')}
              aria-label="Pan canvas down"
              data-testid="canvas-pan-down"
              className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-slate-900 dark:hover:text-white m3-interactive"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <span aria-hidden="true" />
          </div>

          {(viewport.pan.x !== 0 || viewport.pan.y !== 0) && (
            <span
              data-testid="canvas-pan-readout"
              className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full glass-topbar text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300"
            >
              X {viewport.pan.x} · Y {viewport.pan.y}
            </span>
          )}
        </div>

        {/* Floating Bottom-Right Zoom, Fit & Reset Dock */}
        <div
          data-testid="canvas-zoom-controls"
          onPointerDown={stopCanvasPointer}
          onClick={stopCanvasPointer}
          className="print-hide absolute bottom-3 right-3 z-20 flex flex-col items-end gap-1.5"
        >
          {showPresets && (
            <div
              role="menu"
              aria-label="Canvas zoom presets"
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
            aria-label="Zoom canvas controls"
            className="flex items-center gap-1 px-2 py-1.5 rounded-full glass-topbar shadow-md"
          >
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={viewport.zoom <= MIN_ZOOM}
              aria-label="Zoom out diagram canvas"
              title="Zoom out (-)"
              data-testid="canvas-zoom-out"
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
              aria-label="Canvas zoom level"
              data-testid="canvas-zoom-slider"
              className="hidden sm:block w-20 h-1.5 accent-[var(--accent)] cursor-pointer"
            />

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={viewport.zoom >= MAX_ZOOM}
              aria-label="Zoom in diagram canvas"
              title="Zoom in (+)"
              data-testid="canvas-zoom-in"
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowPresets((v) => !v)}
              aria-expanded={showPresets}
              aria-label={`Current canvas zoom ${Math.round(viewport.zoom * 100)} percent. Toggle zoom presets`}
              data-testid="canvas-zoom-percent"
              className="px-2 py-1 text-xs font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 hover:text-[var(--accent)] rounded-full hover:bg-slate-900/5 dark:hover:bg-white/10 min-w-[46px] text-center m3-interactive"
            >
              {formatZoomPercent(viewport.zoom)}
            </button>

            <span className="h-4 w-px bg-slate-300/70 dark:bg-white/15 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={handleFitToView}
              aria-label="Fit canvas to viewport"
              title="Fit to viewport (F)"
              data-testid="canvas-fit-view"
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/12 hover:text-[var(--accent)] m3-interactive"
            >
              <Scan className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleResetView}
              disabled={!modified}
              aria-label="Reset diagram canvas pan and zoom"
              title="Reset view (0)"
              data-testid="canvas-reset-view"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/8 dark:hover:bg-white/12 disabled:opacity-35 m3-interactive whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>
      </div>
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
        {content}
      </>
    );
  }

  return content;
}
