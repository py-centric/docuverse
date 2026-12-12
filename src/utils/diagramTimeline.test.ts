import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHITECTURE_TIMELINE_STEPS,
  TOTAL_TIMELINE_STEPS,
  clampTimelineStep,
  computeEdgeTimelineState,
  computeNodeTimelineState,
  computeTimelineProgressPercent,
  formatTimelineTimestamp,
  getNextTimelineStep,
  getPlaybackIntervalMs,
  getPreviousTimelineStep,
  getPrimaryFocusNodeForStep,
} from './diagramTimeline';

test('timeline step transitions handle forward stepping, loop wrap, stop at end, and reverse stepping', () => {
  assert.deepEqual(getNextTimelineStep(0, 4, true), { nextStep: 1, keepPlaying: true });
  assert.deepEqual(getNextTimelineStep(2, 4, true), { nextStep: 3, keepPlaying: true });
  assert.deepEqual(getNextTimelineStep(4, 4, true), { nextStep: 1, keepPlaying: true });
  assert.deepEqual(getNextTimelineStep(4, 4, false), { nextStep: 4, keepPlaying: false });

  assert.equal(getPreviousTimelineStep(4, 4), 3);
  assert.equal(getPreviousTimelineStep(1, 4), 1);
  assert.equal(getPreviousTimelineStep(0, 4), 1);

  assert.equal(clampTimelineStep(-2, 4), 0);
  assert.equal(clampTimelineStep(9, 4), 4);
  assert.equal(computeTimelineProgressPercent(0, 4), 0);
  assert.equal(computeTimelineProgressPercent(2, 4), 50);
  assert.equal(computeTimelineProgressPercent(4, 4), 100);
});

test('timeline node and edge states distinguish idle, active, completed, and upcoming phases accurately', () => {
  assert.equal(computeEdgeTimelineState(1, 0), 'idle');
  assert.equal(computeEdgeTimelineState(1, 2), 'completed');
  assert.equal(computeEdgeTimelineState(2, 2), 'active');
  assert.equal(computeEdgeTimelineState(4, 2), 'upcoming');

  assert.equal(computeNodeTimelineState('bp-pypulse', 0), 'idle');
  assert.equal(computeNodeTimelineState('bp-pypulse', 1), 'active');
  assert.equal(computeNodeTimelineState('bp-pypulse', 3), 'completed');
  assert.equal(computeNodeTimelineState('bp-wal', 2), 'upcoming');
  assert.equal(computeNodeTimelineState('bp-wal', 4), 'active');

  assert.equal(getPrimaryFocusNodeForStep(1), 'bp-nexus');
  assert.equal(getPrimaryFocusNodeForStep(3), 'bp-ring');
  assert.equal(getPrimaryFocusNodeForStep(0), null);
});

test('timeline playback speeds and timestamps format cleanly', () => {
  assert.equal(ARCHITECTURE_TIMELINE_STEPS.length, TOTAL_TIMELINE_STEPS);
  assert.ok(getPlaybackIntervalMs('0.5x') > getPlaybackIntervalMs('1x'));
  assert.ok(getPlaybackIntervalMs('1x') > getPlaybackIntervalMs('2x'));
  assert.equal(formatTimelineTimestamp(0), '0.0 ms');
  assert.equal(formatTimelineTimestamp(16.3), '16.3 ms');
});
