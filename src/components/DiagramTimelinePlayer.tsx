import {
  Activity,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import {
  PLAYBACK_SPEEDS,
  computeTimelineProgressPercent,
  formatTimelineTimestamp,
  type ArchitectureTimelineStep,
  type PlaybackSpeed,
} from '../utils/diagramTimeline';

interface DiagramTimelinePlayerProps {
  activeStep: number;
  isPlaying: boolean;
  playbackSpeed: PlaybackSpeed;
  loopEnabled: boolean;
  steps: ArchitectureTimelineStep[];
  onTogglePlay: () => void;
  onStepSelect: (step: number) => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onReset: () => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  onToggleLoop: () => void;
}

export function DiagramTimelinePlayer({
  activeStep,
  isPlaying,
  playbackSpeed,
  loopEnabled,
  steps,
  onTogglePlay,
  onStepSelect,
  onPrevStep,
  onNextStep,
  onReset,
  onSpeedChange,
  onToggleLoop,
}: DiagramTimelinePlayerProps) {
  const totalSteps = steps.length;
  const activeStage = steps.find((s) => s.step === activeStep) ?? null;
  const progressPercent = computeTimelineProgressPercent(activeStep, totalSteps);
  const elapsedDisplay = activeStage
    ? formatTimelineTimestamp(activeStage.elapsedMs)
    : '0.0 ms';

  return (
    <section
      aria-label="Architecture flow timeline playback"
      data-testid="canvas-timeline-bar"
      className="rounded-[24px] glass-surface p-4 space-y-3.5"
    >
      {/* Top Playback Controls & Telemetry Counter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="timeline-play-pause"
            aria-label={isPlaying ? 'Pause timeline playback' : 'Play timeline playback'}
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause Flow</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>{activeStep === 0 ? 'Play Flow' : 'Resume Flow'}</span>
              </>
            )}
          </button>

          <div
            role="group"
            aria-label="Timeline step controls"
            className="inline-flex items-center p-1 rounded-full glass-inset gap-0.5"
          >
            <button
              type="button"
              data-testid="timeline-prev-step"
              aria-label="Previous timeline step"
              title="Previous step"
              disabled={activeStep <= 1}
              onClick={onPrevStep}
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 disabled:opacity-35 m3-interactive"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="timeline-next-step"
              aria-label="Next timeline step"
              title="Next step"
              onClick={onNextStep}
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="timeline-reset"
              aria-label="Reset timeline"
              title="Reset timeline"
              disabled={activeStep === 0 && !isPlaying}
              onClick={onReset}
              className="p-1.5 rounded-full text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 disabled:opacity-35 m3-interactive"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Playback Speed Selector */}
          <div
            role="group"
            aria-label="Timeline playback speed"
            className="inline-flex items-center p-1 rounded-full glass-inset"
          >
            {PLAYBACK_SPEEDS.map((speed) => {
              const selected = playbackSpeed === speed;
              return (
                <button
                  key={speed}
                  type="button"
                  data-testid={`timeline-speed-${speed}`}
                  aria-pressed={selected}
                  onClick={() => onSpeedChange(speed)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded-full tabular-nums m3-interactive ${
                    selected
                      ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {speed}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="timeline-loop-toggle"
            aria-pressed={loopEnabled}
            onClick={onToggleLoop}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-full border m3-interactive whitespace-nowrap ${
              loopEnabled
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-slate-200/70 dark:border-white/10 glass-inset text-slate-600 dark:text-slate-300'
            }`}
          >
            <Repeat className="w-3 h-3" />
            <span>Loop</span>
          </button>
        </div>

        {/* Elapsed Clock & Stage Indicator */}
        <div className="flex items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-inset font-mono tabular-nums text-slate-700 dark:text-slate-200">
            <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>{elapsedDisplay}</span>
          </span>
          <span
            data-testid="timeline-step-readout"
            className="font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300"
          >
            {activeStep === 0 ? 'Idle · Ready' : `Step ${activeStep} of ${totalSteps}`}
          </span>
        </div>
      </div>

      {/* Progress Track & Interactive Checkpoints */}
      <div className="space-y-2.5">
        <div
          className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800/80 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-label="Timeline flow progress"
        >
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {steps.map((item) => {
            const isActive = item.step === activeStep;
            const isCompleted = activeStep > 0 && item.step < activeStep;
            return (
              <button
                key={item.step}
                type="button"
                data-testid={`timeline-stage-${item.step}`}
                aria-pressed={isActive}
                onClick={() => onStepSelect(item.step)}
                className={`text-left p-2.5 rounded-2xl border m3-interactive flex flex-col gap-1 ${
                  isActive
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-xs'
                    : isCompleted
                    ? 'border-emerald-500/30 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]'
                    : 'border-slate-200/70 dark:border-white/10 glass-inset hover:bg-white/80 dark:hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span
                    className={`inline-flex items-center gap-1 font-bold ${
                      isActive
                        ? 'text-[var(--accent)]'
                        : isCompleted
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isActive
                            ? 'bg-[var(--accent)] animate-pulse'
                            : 'bg-slate-400/70 dark:bg-slate-500'
                        }`}
                      />
                    )}
                    <span>Stage {item.step}</span>
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {formatTimelineTimestamp(item.elapsedMs)}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {item.title}
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {item.phaseLabel} · {item.protocol}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Stage Telemetry Banner */}
      <div className="px-4 py-3 rounded-2xl glass-inset flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 text-xs">
        {activeStage ? (
          <>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]">
                  <Activity className="w-3.5 h-3.5" />
                  Step {activeStage.step} · {activeStage.title}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
                  +{activeStage.hopLatencyMs.toFixed(1)} ms hop · {activeStage.protocol}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeStage.detail}
              </p>
            </div>
            <code
              data-testid="timeline-telemetry-payload"
              className="shrink-0 max-w-full overflow-x-auto px-3 py-1.5 rounded-xl bg-slate-900/90 dark:bg-slate-950/90 text-emerald-300 font-mono text-[11px] border border-white/10"
            >
              {activeStage.payloadPreview}
            </code>
          </>
        ) : (
          <>
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Full Topology Overview
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Press Play Flow to animate packet hops across SDK, Edge, Control Plane, and Rust Runtime--or select any stage above to inspect payloads.
              </p>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              4 stages · 18.1 ms end-to-end trace
            </span>
          </>
        )}
      </div>
    </section>
  );
}
