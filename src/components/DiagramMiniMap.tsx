import { useMemo, useRef, useState } from 'react';
import { Compass, Minimize2, RotateCcw } from 'lucide-react';
import {
  computeMinimapLayout,
  computePanFromMinimapPoint,
  formatZoomPercent,
  isViewportModified,
  type PanOffset,
  type ViewportTransform,
} from '../utils/diagramViewport';

export interface MinimapNodeBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  selected?: boolean;
  highlighted?: boolean;
  hasNote?: boolean;
}

export interface MinimapEdgeSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  highlighted?: boolean;
}

interface DiagramMiniMapProps {
  surfaceWidth: number;
  surfaceHeight: number;
  contentWidth: number;
  contentHeight: number;
  layerCenterOffset: PanOffset;
  viewport: ViewportTransform;
  nodes: MinimapNodeBox[];
  edges?: MinimapEdgeSegment[];
  onPanTo: (pan: PanOffset, options: { immediate?: boolean }) => void;
  onDragStateChange?: (dragging: boolean) => void;
  onResetView?: () => void;
  testIdPrefix: 'canvas' | 'mermaid';
  compact?: boolean;
}

export function DiagramMiniMap({
  surfaceWidth,
  surfaceHeight,
  contentWidth,
  contentHeight,
  layerCenterOffset,
  viewport,
  nodes,
  edges = [],
  onPanTo,
  onDragStateChange,
  onResetView,
  testIdPrefix,
  compact = false,
}: DiagramMiniMapProps) {
  const [isOpen, setIsOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= 640;
  });
  const [isMinimapDragging, setIsMinimapDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const minimapWidth = compact ? 156 : 180;
  const minimapHeight = compact ? 92 : 104;

  const layout = useMemo(
    () =>
      computeMinimapLayout({
        surfaceWidth,
        surfaceHeight,
        contentWidth,
        contentHeight,
        layerCenterOffset,
        viewport,
        minimapWidth,
        minimapHeight,
        padding: 8,
      }),
    [
      surfaceWidth,
      surfaceHeight,
      contentWidth,
      contentHeight,
      layerCenterOffset,
      viewport,
      minimapWidth,
      minimapHeight,
    ]
  );

  const modified = isViewportModified(viewport);

  const panToClientPoint = (clientX: number, clientY: number, immediate: boolean) => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const minimapX = ((clientX - rect.left) / rect.width) * layout.minimapWidth;
    const minimapY = ((clientY - rect.top) / rect.height) * layout.minimapHeight;

    const nextPan = computePanFromMinimapPoint({
      minimapPoint: { x: minimapX, y: minimapY },
      layout,
      contentWidth,
      contentHeight,
      layerCenterOffset,
      zoom: viewport.zoom,
    });

    onPanTo(nextPan, { immediate });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    setIsMinimapDragging(true);
    onDragStateChange?.(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events where capture is unavailable
    }
    panToClientPoint(e.clientX, e.clientY, false);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    e.stopPropagation();
    const drag = dragRef.current;
    if (!drag) return;
    if (
      !drag.moved &&
      (Math.abs(e.clientX - drag.startX) > 2 || Math.abs(e.clientY - drag.startY) > 2)
    ) {
      drag.moved = true;
    }
    panToClientPoint(e.clientX, e.clientY, true);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    e.stopPropagation();
    const drag = dragRef.current;
    if (drag) {
      try {
        if (e.currentTarget.hasPointerCapture(drag.pointerId)) {
          e.currentTarget.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Ignore if capture was never active
      }
      dragRef.current = null;
    }
    setIsMinimapDragging(false);
    onDragStateChange?.(false);
  };

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  if (!isOpen) {
    return (
      <div
        onPointerDown={stopBubble}
        onClick={stopBubble}
        className="print-hide absolute bottom-16 right-3 z-20"
      >
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          data-testid={`${testIdPrefix}-minimap-toggle`}
          aria-label="Open interactive mini-map navigator"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-topbar shadow-md text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[var(--accent)] m3-interactive whitespace-nowrap"
        >
          <Compass className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Mini-map</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid={`${testIdPrefix}-minimap`}
      onPointerDown={stopBubble}
      onClick={stopBubble}
      className="print-hide absolute bottom-16 right-3 z-20 rounded-2xl glass-topbar shadow-lg overflow-hidden border border-slate-200/70 dark:border-white/12 select-none"
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-slate-200/60 dark:border-white/10 bg-white/45 dark:bg-white/[0.03]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Compass className="w-3 h-3 text-[var(--accent)] shrink-0" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200 whitespace-nowrap">
            Mini-map
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {formatZoomPercent(viewport.zoom)}
          </span>
          {onResetView && modified && (
            <button
              type="button"
              onClick={onResetView}
              aria-label="Reset mini-map viewport"
              title="Reset view"
              data-testid={`${testIdPrefix}-minimap-reset`}
              className="p-0.5 rounded text-slate-500 dark:text-slate-400 hover:text-[var(--accent)]"
            >
              <RotateCcw className="w-2.5 h-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            data-testid={`${testIdPrefix}-minimap-toggle`}
            aria-label="Collapse mini-map"
            title="Collapse mini-map"
            className="p-0.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      <svg
        ref={svgRef}
        width={layout.minimapWidth}
        height={layout.minimapHeight}
        viewBox={`0 0 ${layout.minimapWidth} ${layout.minimapHeight}`}
        data-testid={`${testIdPrefix}-minimap-svg`}
        role="application"
        aria-label="Interactive diagram mini-map. Click or drag to pan viewport."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`block touch-none ${
          isMinimapDragging ? 'cursor-grabbing' : 'cursor-crosshair'
        } bg-slate-100/75 dark:bg-slate-950/75`}
      >
        {/* Diagram Content Bounds */}
        <rect
          x={layout.contentRect.x}
          y={layout.contentRect.y}
          width={layout.contentRect.width}
          height={layout.contentRect.height}
          rx={4}
          className="fill-white/75 dark:fill-slate-900/80 stroke-slate-300/70 dark:stroke-white/10"
          strokeWidth={1}
        />

        {/* Miniature Connections */}
        {edges.map((edge, idx) => (
          <line
            key={`mm-edge-${idx}`}
            x1={layout.contentRect.x + edge.x1 * layout.scale}
            y1={layout.contentRect.y + edge.y1 * layout.scale}
            x2={layout.contentRect.x + edge.x2 * layout.scale}
            y2={layout.contentRect.y + edge.y2 * layout.scale}
            style={edge.highlighted ? { stroke: 'var(--accent)' } : undefined}
            className={
              edge.highlighted ? 'opacity-85' : 'stroke-slate-300 dark:stroke-slate-700'
            }
            strokeWidth={edge.highlighted ? 1.25 : 0.85}
          />
        ))}

        {/* Miniature Nodes */}
        {nodes.map((node) => {
          const nx = layout.contentRect.x + node.x * layout.scale;
          const ny = layout.contentRect.y + node.y * layout.scale;
          const nw = Math.max(4, node.width * layout.scale);
          const nh = Math.max(3, node.height * layout.scale);
          const active = node.selected || node.highlighted;

          return (
            <g key={node.id}>
              <rect
                x={nx}
                y={ny}
                width={nw}
                height={nh}
                rx={1.5}
                style={
                  active
                    ? {
                        fill: 'var(--accent-soft)',
                        stroke: 'var(--accent)',
                      }
                    : undefined
                }
                className={
                  active
                    ? ''
                    : 'fill-slate-300/85 dark:fill-slate-700/90 stroke-slate-400/80 dark:stroke-slate-600'
                }
                strokeWidth={active ? 1.2 : 0.75}
              />
              {node.hasNote && (
                <circle
                  cx={nx + nw - 1}
                  cy={ny + 1}
                  r={2.5}
                  className="fill-amber-500 stroke-white dark:stroke-slate-900"
                  strokeWidth={0.8}
                />
              )}
            </g>
          );
        })}

        {/* Live Draggable Viewport Window Indicator */}
        <rect
          data-testid={`${testIdPrefix}-minimap-viewport`}
          x={layout.viewportRect.x}
          y={layout.viewportRect.y}
          width={Math.max(10, layout.viewportRect.width)}
          height={Math.max(8, layout.viewportRect.height)}
          rx={3}
          style={{
            stroke: 'var(--accent)',
            fill: 'color-mix(in srgb, var(--accent) 16%, transparent)',
          }}
          strokeWidth={1.6}
          className="pointer-events-none"
        />
      </svg>
    </div>
  );
}
