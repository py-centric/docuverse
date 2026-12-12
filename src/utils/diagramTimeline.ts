export type PlaybackSpeed = '0.5x' | '1x' | '2x';
export type TimelineItemState = 'idle' | 'active' | 'completed' | 'upcoming';

export interface ArchitectureTimelineStep {
  step: number;
  title: string;
  phaseLabel: string;
  detail: string;
  protocol: string;
  elapsedMs: number;
  hopLatencyMs: number;
  payloadPreview: string;
  activeNodeIds: string[];
  activeEdgeIds: string[];
}

export interface TimelineEdgeRef {
  id: string;
  from: string;
  to: string;
  stepIndex: number;
}

export const PLAYBACK_SPEEDS: PlaybackSpeed[] = ['0.5x', '1x', '2x'];

export const ARCHITECTURE_TIMELINE_STEPS: ArchitectureTimelineStep[] = [
  {
    step: 1,
    title: 'Telemetry Batch Ingestion',
    phaseLabel: 'Client -> Edge',
    detail:
      'PyPulse SDK flushes compressed HDR latency histograms over HTTP/2 gRPC streams to Nexus Gateway.',
    protocol: 'HTTP/2 + gRPC',
    elapsedMs: 12,
    hopLatencyMs: 12.0,
    payloadPreview: 'telemetry.batch.v2 { p99_ms: 48.2, zone: "eu-west-1", samples: 4096 }',
    activeNodeIds: ['bp-pypulse', 'bp-nexus'],
    activeEdgeIds: ['e1'],
  },
  {
    step: 2,
    title: 'EWMA Failover Evaluation',
    phaseLabel: 'Edge -> Control',
    detail:
      'Nexus Gateway validates Ed25519 tokens and forwards latency deltas to Aether Core for cross-ref quorum scoring.',
    protocol: 'Ed25519 + EWMA',
    elapsedMs: 16,
    hopLatencyMs: 4.0,
    payloadPreview: 'ewma.delta { error_ratio: 0.008, budget_max: 0.015, action: "reweight" }',
    activeNodeIds: ['bp-nexus', 'bp-aether', 'bp-indexer'],
    activeEdgeIds: ['e2', 'e5'],
  },
  {
    step: 3,
    title: 'Zero-Copy Ring Handoff',
    phaseLabel: 'Control -> Runtime',
    detail:
      'Aether Core publishes the signed route table epoch into Helios RingBuffer with 64-byte cache-aligned frames.',
    protocol: 'Lock-Free FFI',
    elapsedMs: 16.3,
    hopLatencyMs: 0.3,
    payloadPreview: 'ring.epoch_frame { epoch: 94821, slots: 65536, alloc_bytes: 0 }',
    activeNodeIds: ['bp-aether', 'bp-ring'],
    activeEdgeIds: ['e3'],
  },
  {
    step: 4,
    title: 'Durable WAL & Canary Gate',
    phaseLabel: 'Runtime Storage & Canary',
    detail:
      'WAL SegmentWriter persists CRC32C segments via io_uring while Nexus Gateway probes confirm HTTP 200 readiness.',
    protocol: 'io_uring Direct I/O',
    elapsedMs: 18.1,
    hopLatencyMs: 1.8,
    payloadPreview: 'wal.commit { lsn: "0x00F4A10", crc32c: "valid", canary_status: 200 }',
    activeNodeIds: ['bp-ring', 'bp-wal', 'bp-nexus', 'bp-indexer'],
    activeEdgeIds: ['e4', 'e6'],
  },
];

export const TOTAL_TIMELINE_STEPS = ARCHITECTURE_TIMELINE_STEPS.length;

export function getPlaybackIntervalMs(speed: PlaybackSpeed): number {
  switch (speed) {
    case '0.5x':
      return 2400;
    case '1x':
      return 1400;
    case '2x':
      return 750;
  }
}

export function getNextTimelineStep(
  currentStep: number,
  totalSteps: number = TOTAL_TIMELINE_STEPS,
  loop: boolean = true
): { nextStep: number; keepPlaying: boolean } {
  if (totalSteps <= 0) {
    return { nextStep: 0, keepPlaying: false };
  }
  if (currentStep <= 0) {
    return { nextStep: 1, keepPlaying: true };
  }
  if (currentStep < totalSteps) {
    return { nextStep: currentStep + 1, keepPlaying: true };
  }
  if (loop) {
    return { nextStep: 1, keepPlaying: true };
  }
  return { nextStep: totalSteps, keepPlaying: false };
}

export function getPreviousTimelineStep(
  currentStep: number,
  totalSteps: number = TOTAL_TIMELINE_STEPS
): number {
  if (totalSteps <= 0) return 0;
  if (currentStep <= 1) return 1;
  return currentStep - 1;
}

export function clampTimelineStep(
  step: number,
  totalSteps: number = TOTAL_TIMELINE_STEPS
): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  return Math.min(totalSteps, Math.floor(step));
}

export function computeEdgeTimelineState(
  edgeStepIndex: number,
  activeStep: number
): TimelineItemState {
  if (activeStep <= 0) return 'idle';
  if (edgeStepIndex === activeStep) return 'active';
  if (edgeStepIndex < activeStep) return 'completed';
  return 'upcoming';
}

export function computeNodeTimelineState(
  nodeId: string,
  activeStep: number,
  steps: ArchitectureTimelineStep[] = ARCHITECTURE_TIMELINE_STEPS
): TimelineItemState {
  if (activeStep <= 0) return 'idle';
  const current = steps.find((s) => s.step === activeStep);
  if (current?.activeNodeIds.includes(nodeId)) {
    return 'active';
  }
  const appearedEarlier = steps.some(
    (s) => s.step < activeStep && s.activeNodeIds.includes(nodeId)
  );
  return appearedEarlier ? 'completed' : 'upcoming';
}

export function getPrimaryFocusNodeForStep(
  activeStep: number,
  steps: ArchitectureTimelineStep[] = ARCHITECTURE_TIMELINE_STEPS
): string | null {
  const stepObj = steps.find((s) => s.step === activeStep);
  if (!stepObj || stepObj.activeNodeIds.length === 0) return null;
  return stepObj.activeNodeIds[stepObj.activeNodeIds.length - 1];
}

export function formatTimelineTimestamp(elapsedMs: number): string {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return '0.0 ms';
  return `${elapsedMs.toFixed(1)} ms`;
}

export function computeTimelineProgressPercent(
  activeStep: number,
  totalSteps: number = TOTAL_TIMELINE_STEPS
): number {
  if (activeStep <= 0 || totalSteps <= 0) return 0;
  return Math.min(100, Math.round((activeStep / totalSteps) * 100));
}
