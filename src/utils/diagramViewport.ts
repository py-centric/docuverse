export interface PanOffset {
  x: number;
  y: number;
}

export interface ViewportTransform {
  zoom: number;
  pan: PanOffset;
}

export type PanDirection = 'up' | 'down' | 'left' | 'right';

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 3.0;
export const DEFAULT_ZOOM_STEP = 0.25;
export const DEFAULT_PAN_STEP = 80;
export const ZOOM_PRESETS = [0.5, 0.75, 1, 1.5, 2] as const;

export const INITIAL_VIEWPORT_TRANSFORM: ViewportTransform = {
  zoom: 1,
  pan: { x: 0, y: 0 },
};

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  return Math.round(clamped * 100) / 100;
}

export function stepZoom(
  currentZoom: number,
  direction: 'in' | 'out',
  step: number = DEFAULT_ZOOM_STEP
): number {
  const delta = direction === 'in' ? step : -step;
  return clampZoom(currentZoom + delta);
}

/**
 * Returns a fresh centered 100% viewport (or clones a provided baseline transform).
 */
export function resetViewport(
  baseline: ViewportTransform = INITIAL_VIEWPORT_TRANSFORM
): ViewportTransform {
  return {
    zoom: clampZoom(baseline.zoom),
    pan: { x: Math.round(baseline.pan.x), y: Math.round(baseline.pan.y) },
  };
}

/**
 * Checks whether the active viewport differs from a baseline transform (default 100% at 0,0).
 */
export function isViewportModified(
  current: ViewportTransform,
  baseline: ViewportTransform = INITIAL_VIEWPORT_TRANSFORM
): boolean {
  return (
    Math.abs(current.zoom - baseline.zoom) >= 0.005 ||
    Math.round(current.pan.x) !== Math.round(baseline.pan.x) ||
    Math.round(current.pan.y) !== Math.round(baseline.pan.y)
  );
}

/**
 * Formats a zoom multiplier (e.g. 1.25) as an integer percentage string ("125%").
 */
export function formatZoomPercent(zoom: number): string {
  return `${Math.round(clampZoom(zoom) * 100)}%`;
}

/**
 * Zooms while keeping the diagram point beneath `focalPoint` anchored on screen.
 * Coordinates are relative to the viewport center (`origin-center` CSS transform).
 */
export function zoomAroundPoint(
  current: ViewportTransform,
  targetZoom: number,
  focalOffsetFromCenter: PanOffset
): ViewportTransform {
  const nextZoom = clampZoom(targetZoom);
  if (nextZoom === current.zoom) {
    return current;
  }

  const ratio = nextZoom / current.zoom;
  const nextX = Math.round(
    focalOffsetFromCenter.x - (focalOffsetFromCenter.x - current.pan.x) * ratio
  );
  const nextY = Math.round(
    focalOffsetFromCenter.y - (focalOffsetFromCenter.y - current.pan.y) * ratio
  );

  return {
    zoom: nextZoom,
    pan: { x: nextX, y: nextY },
  };
}

/**
 * Nudges the camera viewport in the requested exploration direction.
 * Pressing "right" pans the viewport right (shifting content left by -step).
 */
export function nudgePan(
  pan: PanOffset,
  direction: PanDirection,
  step: number = DEFAULT_PAN_STEP
): PanOffset {
  switch (direction) {
    case 'up':
      return { x: pan.x, y: pan.y + step };
    case 'down':
      return { x: pan.x, y: pan.y - step };
    case 'left':
      return { x: pan.x + step, y: pan.y };
    case 'right':
      return { x: pan.x - step, y: pan.y };
  }
}

/**
 * Computes a clean fit-to-viewport scale and centered pan offset for a rendered SVG.
 */
export function computeFitViewport(
  viewportWidth: number,
  viewportHeight: number,
  contentWidth: number,
  contentHeight: number,
  padding: number = 48
): ViewportTransform {
  if (
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    contentWidth <= 0 ||
    contentHeight <= 0
  ) {
    return { zoom: 1, pan: { x: 0, y: 0 } };
  }

  const availW = Math.max(80, viewportWidth - padding * 2);
  const availH = Math.max(80, viewportHeight - padding * 2);
  const scaleX = availW / contentWidth;
  const scaleY = availH / contentHeight;
  const rawFit = Math.min(scaleX, scaleY, 1.5);

  return {
    zoom: clampZoom(rawFit),
    pan: { x: 0, y: 0 },
  };
}

export const DEFAULT_FOCUS_MIN_ZOOM = 1.15;

export interface AutoCenterViewportInput {
  current: ViewportTransform;
  /** Center of the target node in screen or surface-local coordinates */
  nodeCenter: PanOffset;
  /** Center of the viewport surface in the same coordinate space */
  surfaceCenter: PanOffset;
  /** Center of the transformed layer in the same coordinate space (defaults to surfaceCenter + current.pan) */
  layerCenter?: PanOffset;
  /** Minimum focus zoom applied when centering on a node (defaults to 1.15) */
  minFocusZoom?: number;
}

/**
 * Computes a target pan and zoom transform that smoothly centers a clicked diagram node
 * inside the viewport surface under `origin-center` (`translate3d(pan) scale(zoom)`).
 */
export function computeAutoCenterViewport({
  current,
  nodeCenter,
  surfaceCenter,
  layerCenter,
  minFocusZoom = DEFAULT_FOCUS_MIN_ZOOM,
}: AutoCenterViewportInput): ViewportTransform {
  const safeCurrentZoom =
    Number.isFinite(current.zoom) && current.zoom > 0 ? current.zoom : 1;
  const targetZoom = clampZoom(Math.max(safeCurrentZoom, minFocusZoom));

  const effectiveLayerCenter = layerCenter ?? {
    x: surfaceCenter.x + current.pan.x,
    y: surfaceCenter.y + current.pan.y,
  };

  const unscaledFromOrigin = {
    x: (nodeCenter.x - effectiveLayerCenter.x) / safeCurrentZoom,
    y: (nodeCenter.y - effectiveLayerCenter.y) / safeCurrentZoom,
  };

  const untransformedLayerCenter = {
    x: effectiveLayerCenter.x - current.pan.x,
    y: effectiveLayerCenter.y - current.pan.y,
  };

  return {
    zoom: targetZoom,
    pan: {
      x: Math.round(
        surfaceCenter.x - untransformedLayerCenter.x - targetZoom * unscaledFromOrigin.x
      ),
      y: Math.round(
        surfaceCenter.y - untransformedLayerCenter.y - targetZoom * unscaledFromOrigin.y
      ),
    },
  };
}

export interface SvgPointCenterInput {
  current: ViewportTransform;
  svgPoint: PanOffset;
  viewBoxWidth: number;
  viewBoxHeight: number;
  /** Unscaled rendered SVG width & height inside the transform layer */
  svgWidth: number;
  svgHeight: number;
  /** Optional offset of untransformed transform layer center relative to viewport surface center */
  layerCenterOffset?: PanOffset;
  minFocusZoom?: number;
}

/**
 * Computes pan & zoom to center a point defined in an SVG's viewBox coordinate system.
 */
export function computeSvgPointCenterViewport({
  current,
  svgPoint,
  viewBoxWidth,
  viewBoxHeight,
  svgWidth,
  svgHeight,
  layerCenterOffset = { x: 0, y: 0 },
  minFocusZoom = DEFAULT_FOCUS_MIN_ZOOM,
}: SvgPointCenterInput): ViewportTransform {
  const safeCurrentZoom =
    Number.isFinite(current.zoom) && current.zoom > 0 ? current.zoom : 1;
  const targetZoom = clampZoom(Math.max(safeCurrentZoom, minFocusZoom));

  if (viewBoxWidth <= 0 || viewBoxHeight <= 0 || svgWidth <= 0 || svgHeight <= 0) {
    return { zoom: targetZoom, pan: { x: 0, y: 0 } };
  }

  const uniformScale = Math.min(svgWidth / viewBoxWidth, svgHeight / viewBoxHeight);
  const dx = (svgPoint.x - viewBoxWidth / 2) * uniformScale;
  const dy = (svgPoint.y - viewBoxHeight / 2) * uniformScale;

  return {
    zoom: targetZoom,
    pan: {
      x: Math.round(-layerCenterOffset.x - dx * targetZoom),
      y: Math.round(-layerCenterOffset.y - dy * targetZoom),
    },
  };
}

export interface MinimapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MinimapLayout {
  scale: number;
  contentRect: MinimapRect;
  viewportRect: MinimapRect;
  minimapWidth: number;
  minimapHeight: number;
}

export interface MinimapLayoutInput {
  surfaceWidth: number;
  surfaceHeight: number;
  contentWidth: number;
  contentHeight: number;
  layerCenterOffset?: PanOffset;
  viewport: ViewportTransform;
  minimapWidth: number;
  minimapHeight: number;
  padding?: number;
}

/**
 * Computes mini-map bounding geometry and the live viewport indicator rectangle
 * in mini-map coordinate space.
 */
export function computeMinimapLayout({
  surfaceWidth,
  surfaceHeight,
  contentWidth,
  contentHeight,
  layerCenterOffset = { x: 0, y: 0 },
  viewport,
  minimapWidth,
  minimapHeight,
  padding = 8,
}: MinimapLayoutInput): MinimapLayout {
  const safeMinimapW = Math.max(40, minimapWidth);
  const safeMinimapH = Math.max(40, minimapHeight);
  const availW = Math.max(16, safeMinimapW - padding * 2);
  const availH = Math.max(16, safeMinimapH - padding * 2);
  const safeContentW = contentWidth > 0 ? contentWidth : 1;
  const safeContentH = contentHeight > 0 ? contentHeight : 1;
  const safeSurfaceW = surfaceWidth > 0 ? surfaceWidth : safeContentW;
  const safeSurfaceH = surfaceHeight > 0 ? surfaceHeight : safeContentH;
  const safeZoom = Number.isFinite(viewport.zoom) && viewport.zoom > 0 ? viewport.zoom : 1;

  const scale = Math.min(availW / safeContentW, availH / safeContentH);
  const drawnW = safeContentW * scale;
  const drawnH = safeContentH * scale;
  const offsetX = (safeMinimapW - drawnW) / 2;
  const offsetY = (safeMinimapH - drawnH) / 2;

  const viewContentLeft =
    safeContentW / 2 + (-safeSurfaceW / 2 - layerCenterOffset.x - viewport.pan.x) / safeZoom;
  const viewContentTop =
    safeContentH / 2 + (-safeSurfaceH / 2 - layerCenterOffset.y - viewport.pan.y) / safeZoom;
  const viewContentW = safeSurfaceW / safeZoom;
  const viewContentH = safeSurfaceH / safeZoom;

  return {
    scale,
    minimapWidth: safeMinimapW,
    minimapHeight: safeMinimapH,
    contentRect: {
      x: offsetX,
      y: offsetY,
      width: drawnW,
      height: drawnH,
    },
    viewportRect: {
      x: offsetX + viewContentLeft * scale,
      y: offsetY + viewContentTop * scale,
      width: viewContentW * scale,
      height: viewContentH * scale,
    },
  };
}

export interface MinimapPanInput {
  minimapPoint: PanOffset;
  layout: MinimapLayout;
  contentWidth: number;
  contentHeight: number;
  layerCenterOffset?: PanOffset;
  zoom: number;
}

/**
 * Converts a click or drag coordinate inside the mini-map into the main viewport
 * pan offset that centers that diagram location on screen.
 */
export function computePanFromMinimapPoint({
  minimapPoint,
  layout,
  contentWidth,
  contentHeight,
  layerCenterOffset = { x: 0, y: 0 },
  zoom,
}: MinimapPanInput): PanOffset {
  if (layout.scale <= 0 || contentWidth <= 0 || contentHeight <= 0) {
    return { x: 0, y: 0 };
  }
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const rawContentX = (minimapPoint.x - layout.contentRect.x) / layout.scale;
  const rawContentY = (minimapPoint.y - layout.contentRect.y) / layout.scale;
  const clampedX = Math.min(contentWidth, Math.max(0, rawContentX));
  const clampedY = Math.min(contentHeight, Math.max(0, rawContentY));

  return {
    x: Math.round(-layerCenterOffset.x - safeZoom * (clampedX - contentWidth / 2)),
    y: Math.round(-layerCenterOffset.y - safeZoom * (clampedY - contentHeight / 2)),
  };
}


