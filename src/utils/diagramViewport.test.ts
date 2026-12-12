import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_VIEWPORT_TRANSFORM,
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
  computeAutoCenterViewport,
  computeFitViewport,
  computeMinimapLayout,
  computePanFromMinimapPoint,
  computeSvgPointCenterViewport,
  formatZoomPercent,
  isViewportModified,
  nudgePan,
  resetViewport,
  stepZoom,
  zoomAroundPoint,
} from './diagramViewport';

test('clampZoom and stepZoom enforce [0.25, 3.0] bounds with clean rounding', () => {
  assert.equal(clampZoom(0.05), MIN_ZOOM);
  assert.equal(clampZoom(9.9), MAX_ZOOM);
  assert.equal(clampZoom(1.3333), 1.33);
  assert.equal(clampZoom(Number.NaN), 1);

  assert.equal(stepZoom(1, 'in'), 1.25);
  assert.equal(stepZoom(1, 'out'), 0.75);
  assert.equal(stepZoom(MAX_ZOOM, 'in'), MAX_ZOOM);
  assert.equal(stepZoom(MIN_ZOOM, 'out'), MIN_ZOOM);
  assert.equal(formatZoomPercent(1.25), '125%');
});

test('zoomAroundPoint preserves the diagram coordinate under the cursor focal offset', () => {
  const centered = zoomAroundPoint({ zoom: 1, pan: { x: 0, y: 0 } }, 2, { x: 0, y: 0 });
  assert.equal(centered.zoom, 2);
  assert.deepEqual(centered.pan, { x: 0, y: 0 });

  const offCenter = zoomAroundPoint({ zoom: 1, pan: { x: 0, y: 0 } }, 2, { x: 100, y: -50 });
  assert.equal(offCenter.zoom, 2);
  assert.deepEqual(offCenter.pan, { x: -100, y: 50 });
});

test('nudgePan shifts viewport offsets accurately in all four directions', () => {
  assert.deepEqual(nudgePan({ x: 0, y: 0 }, 'right', 60), { x: -60, y: 0 });
  assert.deepEqual(nudgePan({ x: 0, y: 0 }, 'left', 60), { x: 60, y: 0 });
  assert.deepEqual(nudgePan({ x: 0, y: 0 }, 'down', 60), { x: 0, y: -60 });
  assert.deepEqual(nudgePan({ x: 0, y: 0 }, 'up', 60), { x: 0, y: 60 });
});

test('resetViewport and isViewportModified detect pan/zoom changes and restore baseline cleanly', () => {
  assert.equal(isViewportModified(INITIAL_VIEWPORT_TRANSFORM), false);
  assert.equal(isViewportModified({ zoom: 1.25, pan: { x: 0, y: 0 } }), true);
  assert.equal(isViewportModified({ zoom: 1, pan: { x: -40, y: 20 } }), true);

  const restored = resetViewport();
  assert.deepEqual(restored, { zoom: 1, pan: { x: 0, y: 0 } });
  assert.notEqual(restored.pan, INITIAL_VIEWPORT_TRANSFORM.pan);

  const customBaseline = { zoom: 0.75, pan: { x: 0, y: 0 } };
  assert.equal(isViewportModified({ zoom: 0.75, pan: { x: 0, y: 0 } }, customBaseline), false);
  assert.deepEqual(resetViewport(customBaseline), { zoom: 0.75, pan: { x: 0, y: 0 } });
});

test('computeFitViewport scales wide or tall architecture diagrams cleanly inside the container', () => {
  const fitLarge = computeFitViewport(896, 496, 1600, 800, 48);
  assert.equal(fitLarge.zoom, 0.5);
  assert.deepEqual(fitLarge.pan, { x: 0, y: 0 });

  const fitSmall = computeFitViewport(900, 500, 200, 120, 48);
  assert.equal(fitSmall.zoom, 1.5);

  const invalid = computeFitViewport(0, 500, 800, 400);
  assert.equal(invalid.zoom, 1);
  assert.deepEqual(invalid.pan, { x: 0, y: 0 });
});

test('computeAutoCenterViewport centers a clicked node at target focus zoom regardless of prior pan/zoom or layer offset', () => {
  // From baseline 1.0x zoom, clicking a node +200px right and -80px above center zooms to 1.2x and shifts pan by (-240, 96)
  const focused = computeAutoCenterViewport({
    current: { zoom: 1, pan: { x: 0, y: 0 } },
    surfaceCenter: { x: 500, y: 300 },
    nodeCenter: { x: 700, y: 220 },
    minFocusZoom: 1.2,
  });
  assert.equal(focused.zoom, 1.2);
  assert.deepEqual(focused.pan, { x: -240, y: 96 });

  // Preserves higher existing zoom (1.5x > 1.15x) and accounts for asymmetric padding offset (-16px)
  const preservedZoom = computeAutoCenterViewport({
    current: { zoom: 1.5, pan: { x: -90, y: 30 } },
    surfaceCenter: { x: 500, y: 300 },
    layerCenter: { x: 500 - 90, y: 300 - 16 + 30 },
    nodeCenter: { x: 500 - 90 + 150, y: 300 - 16 + 30 - 75 },
    minFocusZoom: 1.15,
  });
  assert.equal(preservedZoom.zoom, 1.5);
  // New node screen position = (500, 284) + pan + (150, -75) must equal surfaceCenter (500, 300)
  assert.deepEqual(preservedZoom.pan, { x: -150, y: 91 });
});

test('computeSvgPointCenterViewport converts SVG viewBox coordinates into centered viewport pan/zoom', () => {
  const centered = computeSvgPointCenterViewport({
    current: { zoom: 1, pan: { x: 0, y: 0 } },
    svgPoint: { x: 972, y: 82 },
    viewBoxWidth: 1080,
    viewBoxHeight: 330,
    svgWidth: 1080,
    svgHeight: 330,
    minFocusZoom: 1.15,
  });
  assert.equal(centered.zoom, 1.15);
  // dx = 972 - 540 = 432 -> -432 * 1.15 = -497; dy = 82 - 165 = -83 -> 83 * 1.15 = 95
  assert.deepEqual(centered.pan, { x: -497, y: 95 });
});

test('computeMinimapLayout and computePanFromMinimapPoint round-trip viewport coordinates accurately', () => {
  const layout = computeMinimapLayout({
    surfaceWidth: 700,
    surfaceHeight: 400,
    contentWidth: 1000,
    contentHeight: 500,
    layerCenterOffset: { x: 0, y: -16 },
    viewport: { zoom: 2, pan: { x: 0, y: 16 } },
    minimapWidth: 180,
    minimapHeight: 100,
    padding: 10,
  });

  // scale = min(160/1000, 80/500) = 0.16; contentRect = (10, 10, 160, 80)
  assert.ok(Math.abs(layout.scale - 0.16) < 1e-6);
  assert.equal(layout.contentRect.x, 10);
  assert.equal(layout.contentRect.y, 10);
  assert.equal(layout.contentRect.width, 160);
  assert.equal(layout.contentRect.height, 80);

  // At pan=(0, 16) with layerCenterOffset=(0, -16), viewport center maps exactly to content center (90, 50)
  const viewCenterX = layout.viewportRect.x + layout.viewportRect.width / 2;
  const viewCenterY = layout.viewportRect.y + layout.viewportRect.height / 2;
  assert.ok(Math.abs(viewCenterX - 90) < 0.01);
  assert.ok(Math.abs(viewCenterY - 50) < 0.01);

  // Clicking 80% across mini-map content width shifts pan so that point centers on main viewport
  const targetMinimapX = layout.contentRect.x + layout.contentRect.width * 0.8;
  const targetMinimapY = layout.contentRect.y + layout.contentRect.height * 0.2;
  const nextPan = computePanFromMinimapPoint({
    minimapPoint: { x: targetMinimapX, y: targetMinimapY },
    layout,
    contentWidth: 1000,
    contentHeight: 500,
    layerCenterOffset: { x: 0, y: -16 },
    zoom: 2,
  });

  // dx = (800 - 500) = 300 -> panX = -2 * 300 = -600
  // dy = (100 - 250) = -150 -> panY = -(-16) - 2 * (-150) = 316
  assert.deepEqual(nextPan, { x: -600, y: 316 });

  const updated = computeMinimapLayout({
    surfaceWidth: 700,
    surfaceHeight: 400,
    contentWidth: 1000,
    contentHeight: 500,
    layerCenterOffset: { x: 0, y: -16 },
    viewport: { zoom: 2, pan: nextPan },
    minimapWidth: 180,
    minimapHeight: 100,
    padding: 10,
  });
  const nextCenterX = updated.viewportRect.x + updated.viewportRect.width / 2;
  const nextCenterY = updated.viewportRect.y + updated.viewportRect.height / 2;
  assert.ok(Math.abs(nextCenterX - targetMinimapX) < 0.5);
  assert.ok(Math.abs(nextCenterY - targetMinimapY) < 0.5);
});


