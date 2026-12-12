import type {
  ApiEndpoint,
  DependencyEdge,
  DependencyNode,
  DeploymentRecord,
  DiagramItem,
  DocPage,
  GitCommit,
  ProjectRepo,
  ReleaseEntry,
  VisualChangelogEntry,
} from '../types/docs';

export const INITIAL_PROJECTS: ProjectRepo[] = [
  {
    id: 'aether-core',
    name: 'Aether Core',
    slug: 'org/aether-core',
    engine: 'zensical',
    language: 'Go / TypeScript',
    repositoryUrl: 'https://git.internal/org/aether-core',
    defaultBranch: 'main',
    description:
      'Distributed mesh control plane, routing topology manager, and multi-region documentation authored with Zensical Markdown.',
    maintainers: ['Elena Rostova', 'Marcus Vance'],
    latestVersion: 'v1.2.0',
    modulesTracked: 18,
    lastSyncedAt: '2026-12-03 09:12 UTC',
    versions: [
      { version: 'v1.2.0', releasedAt: '2026-11-28', status: 'latest', commitSha: '9f4a21c', docCoverage: 96, breakingChanges: 1 },
      { version: 'v1.1.1', releasedAt: '2026-09-14', status: 'supported', commitSha: '4c8e10b', docCoverage: 91, breakingChanges: 0 },
      { version: 'v1.0.4', releasedAt: '2026-06-02', status: 'deprecated', commitSha: '1b7d03a', docCoverage: 84, breakingChanges: 0 },
    ],
  },
  {
    id: 'helios-runtime',
    name: 'Helios Runtime',
    slug: 'org/helios-runtime',
    engine: 'cargo',
    language: 'Rust',
    repositoryUrl: 'https://git.internal/org/helios-runtime',
    defaultBranch: 'main',
    description:
      'Zero-copy execution engine, lock-free ring buffers, and WAL storage crate documented via Cargo Docs (rustdoc).',
    maintainers: ['Kenji Takahashi', 'Nadia Okafor'],
    latestVersion: 'v1.4.0',
    modulesTracked: 24,
    lastSyncedAt: '2026-12-03 08:54 UTC',
    versions: [
      { version: 'v1.4.0', releasedAt: '2026-11-21', status: 'latest', commitSha: 'e71b90f', docCoverage: 98, breakingChanges: 0 },
      { version: 'v1.2.0', releasedAt: '2026-08-30', status: 'supported', commitSha: 'a29d44e', docCoverage: 94, breakingChanges: 1 },
      { version: 'v1.1.1', releasedAt: '2026-05-19', status: 'supported', commitSha: '7d3c28a', docCoverage: 89, breakingChanges: 0 },
    ],
  },
  {
    id: 'pypulse-sdk',
    name: 'PyPulse SDK',
    slug: 'org/pypulse-sdk',
    engine: 'sphinx',
    language: 'Python 3.12',
    repositoryUrl: 'https://git.internal/org/pypulse-sdk',
    defaultBranch: 'main',
    description:
      'Asynchronous Python telemetry and pipeline ingestion client compiled with Sphinx autodoc and intersphinx cross-linking.',
    maintainers: ['Priya Subramanian', 'Liam O’Connor'],
    latestVersion: 'v3.2.0',
    modulesTracked: 15,
    lastSyncedAt: '2026-12-03 09:05 UTC',
    versions: [
      { version: 'v3.2.0', releasedAt: '2026-11-26', status: 'latest', commitSha: 'c40f12d', docCoverage: 95, breakingChanges: 0 },
      { version: 'v3.1.4', releasedAt: '2026-09-04', status: 'supported', commitSha: '8a1e67c', docCoverage: 92, breakingChanges: 0 },
      { version: 'v2.8.0', releasedAt: '2026-04-11', status: 'deprecated', commitSha: '3f5b219', docCoverage: 86, breakingChanges: 2 },
    ],
  },
  {
    id: 'nexus-gateway',
    name: 'Nexus Gateway',
    slug: 'org/nexus-gateway',
    engine: 'openapi',
    language: 'OpenAPI 3.1 / Protobuf',
    repositoryUrl: 'https://git.internal/org/nexus-gateway',
    defaultBranch: 'main',
    description:
      'Public REST and gRPC edge API gateway with auto-generated endpoint contracts, schema validation, and request sandboxing.',
    maintainers: ['Marcus Vance', 'Sofia Alvarez'],
    latestVersion: 'v1.2.0',
    modulesTracked: 12,
    lastSyncedAt: '2026-12-03 09:18 UTC',
    versions: [
      { version: 'v1.2.0', releasedAt: '2026-11-30', status: 'latest', commitSha: 'd88e51b', docCoverage: 99, breakingChanges: 0 },
      { version: 'v1.1.1', releasedAt: '2026-09-18', status: 'supported', commitSha: '5a2c90e', docCoverage: 95, breakingChanges: 0 },
    ],
  },
];

export const INITIAL_DOC_PAGES: DocPage[] = [
  {
    id: 'aether-mesh-routing',
    projectId: 'aether-core',
    engine: 'zensical',
    category: 'Architecture',
    title: 'Mesh Routing & Adaptive Failover',
    path: 'docs/architecture/mesh-routing.md',
    readTimeMin: 6,
    symbols: ['MeshPolicy', 'AdaptiveRouter', 'ConsistentHashRing', 'failover_budget'],
    tags: ['zensical', 'routing', 'failover', 'control-plane'],
    outboundRefs: [
      {
        refId: 'ref-helios-ring',
        label: 'helios_runtime::RingBuffer',
        syntax: '[[cargo:helios_runtime::RingBuffer]]',
        targetDocId: 'helios-ringbuffer',
        targetProjectId: 'helios-runtime',
        targetEngine: 'cargo',
        targetVersion: 'v1.4.0',
        summary: 'Zero-copy bounded ring buffer backing packet dispatch queues.',
      },
      {
        refId: 'ref-pypulse-client',
        label: 'pypulse.client.TelemetryClient',
        syntax: '[[sphinx:pypulse.client.TelemetryClient]]',
        targetDocId: 'pypulse-telemetry-client',
        targetProjectId: 'pypulse-sdk',
        targetEngine: 'sphinx',
        targetVersion: 'v3.2.0',
        summary: 'Async telemetry SDK emitting latency histograms to the control plane.',
      },
      {
        refId: 'ref-nexus-edge',
        label: 'Nexus Edge Routing Contract',
        syntax: '[[openapi:nexus-gateway/routing]]',
        targetDocId: 'nexus-edge-contract',
        targetProjectId: 'nexus-gateway',
        targetEngine: 'openapi',
        targetVersion: 'v1.2.0',
        summary: 'REST & gRPC edge admission schema for mesh routes.',
      },
    ],
    snapshots: {
      'v1.2.0': {
        version: 'v1.2.0',
        updatedAt: '2026-11-28',
        commitSha: '9f4a21c',
        summary:
          'Configure deterministic weighted routing, cross-region circuit breakers, and zero-downtime canary drainage across Aether Core control plane clusters.',
        rawFormat: 'md',
        rawSource: `---
title: Mesh Routing & Adaptive Failover
engine: zensical
version: v1.2.0
cross_refs:
  - cargo:helios_runtime::RingBuffer
  - sphinx:pypulse.client.TelemetryClient
---

# Mesh Routing & Adaptive Failover

Aether Core v1.2.0 replaces static weight tables with **EWMA latency-aware rings** synchronized every 250ms across edge nodes.

!!! note "Breaking Configuration Change in v1.2.0"
    The legacy \`static_fallback\` block has been replaced by \`failover_budget.max_error_ratio\`.

\`\`\`yaml
routing:
  policy: ewma-consistent-hash
  failover_budget:
    max_error_ratio: 0.015
    drain_window: 15s
\`\`\``,
        sections: [
          {
            id: 'overview',
            heading: 'Control Plane Topology',
            body: 'Aether Core v1.2.0 introduces EWMA (Exponentially Weighted Moving Average) latency scoring directly into the consistent hash ring. Control nodes ingest live telemetry from PyPulse SDK clients and broadcast compact routing tables to Helios Runtime worker threads over a lock-free ring buffer.',
            subsections: [
              {
                id: 'ewma-latency-scoring',
                heading: 'EWMA Latency Scoring',
                body: 'Each control plane replica maintains a decaying latency accumulator per availability zone using a 250ms sampling half-life. When p99 latency crosses the configured knee threshold, zone weights attenuate smoothly instead of flapping between healthy and unhealthy states, preserving connection pool locality across regional edges.',
              },
              {
                id: 'ring-buffer-broadcast',
                heading: 'Zero-Copy Ring Buffer Broadcast',
                body: 'Signed routing snapshots are serialized into cache-line aligned frames and handed off to Helios Runtime workers without allocating on the request hot path. Worker threads observe new route epochs atomically on the next dispatch cycle with bounded sub-millisecond propagation skew.',
              },
            ],
            admonition: {
              kind: 'warning',
              title: 'Breaking Change in v1.2.0',
              body: 'The legacy static_fallback directive used in v1.1.1 has been removed in favor of failover_budget.max_error_ratio to prevent cascading retry storms.',
            },
            inlineRefs: ['ref-helios-ring', 'ref-pypulse-client'],
          },
          {
            id: 'policy-config',
            heading: 'Declarative Policy Configuration',
            body: 'Zensical multi-tab code blocks let platform teams copy equivalent YAML manifests or typed Go policy builders directly into repository workflows.',
            subsections: [
              {
                id: 'failover-budget-semantics',
                heading: 'Failover Budget Semantics',
                body: 'The failover_budget block caps the aggregate error ratio tolerated before traffic shifts away from a degraded zone. Pair max_error_ratio with drain_window so active HTTP/2 streams finish cleanly while new connections immediately route to secondary capacity.',
              },
            ],
            codeTabs: [
              {
                label: 'aether.yaml (v1.2.0)',
                language: 'yaml',
                code: `routing:
  policy: ewma-consistent-hash
  sync_interval: 250ms
  failover_budget:
    max_error_ratio: 0.015
    drain_window: 15s
  ring_buffer:
    crate: helios_runtime::RingBuffer
    capacity: 65536`,
              },
              {
                label: 'policy.go',
                language: 'go',
                code: `policy := aether.NewMeshPolicy(
  aether.WithAlgorithm(aether.EWMAConsistentHash),
  aether.WithFailoverBudget(0.015, 15*time.Second),
  aether.WithZeroCopyQueue(65536),
)
if err := router.Apply(ctx, policy); err != nil {
  return fmt.Errorf("apply mesh policy: %w", err)
}`,
              },
            ],
          },
          {
            id: 'sequence-inline',
            heading: 'Failover Propagation Sequence',
            body: 'When an edge zone exceeds its error budget, Nexus Gateway receives an atomic weight update and drains in-flight requests gracefully.',
            subsections: [
              {
                id: 'canary-drain-verification',
                heading: 'Canary Drain Verification',
                body: 'Before cutting over 100% of regional traffic, Aether Core verifies signed epoch acknowledgments from at least two-thirds of active Nexus Gateway PoPs. If an edge node lags behind by more than two sync intervals, the control plane emits a drift alert and holds the previous route snapshot.',
              },
            ],
            mermaidTitle: 'Adaptive Failover Propagation',
            mermaidCode: `sequenceDiagram
  participant SDK as PyPulse SDK
  participant GW as Nexus Gateway
  participant CP as Aether Core v1.2
  participant RT as Helios Runtime
  SDK->>GW: Stream telemetry batch
  GW->>CP: Report p99 latency spike
  CP->>CP: Compute EWMA failover weights
  CP-->>GW: Push signed route table v42
  CP-->>RT: Commit RingBuffer slot swap
  GW-->>SDK: 200 OK (rerouted to eu-west-2)`,
            inlineRefs: ['ref-nexus-edge'],
          },
        ],
      },
      'v1.1.1': {
        version: 'v1.1.1',
        updatedAt: '2026-09-14',
        commitSha: '4c8e10b',
        versionNotice:
          'You are viewing Aether Core v1.1.1. Version v1.2.0 supersedes static_fallback routing with EWMA failover budgets.',
        summary:
          'Configure static weighted routing and regional failover pools in Aether Core v1.1.1.',
        rawFormat: 'md',
        rawSource: `---
title: Mesh Routing & Static Failover
engine: zensical
version: v1.1.1
---

# Mesh Routing (v1.1.1)

Aether Core v1.1.1 uses static weight tables and explicit \`static_fallback\` priority lists.`,
        sections: [
          {
            id: 'overview-111',
            heading: 'Static Weight Pools (v1.1.1)',
            body: 'In v1.1.1, Aether Core assigns fixed integer weights per region and shifts traffic only when a health probe fails three consecutive checks. Upgrade to v1.2.0 for sub-second EWMA latency awareness.',
            subsections: [
              {
                id: 'legacy-fallback-lists',
                heading: 'Legacy Static Fallback Lists',
                body: 'Operators specify explicit primary and secondary regions under static_fallback. Failback requires manual weight restoration once the primary cluster recovers.',
              },
            ],
            admonition: {
              kind: 'note',
              title: 'Legacy Configuration Format',
              body: 'v1.1.1 accepts static_fallback blocks. These are deprecated and removed in v1.2.0.',
            },
            codeTabs: [
              {
                label: 'aether.yaml (v1.1.1)',
                language: 'yaml',
                code: `routing:
  policy: static-weighted
  health_check_retries: 3
  static_fallback:
    primary: us-east-1
    secondary: eu-west-1`,
              },
            ],
            inlineRefs: ['ref-helios-ring'],
          },
        ],
      },
      'v1.0.4': {
        version: 'v1.0.4',
        updatedAt: '2026-06-02',
        commitSha: '1b7d03a',
        versionNotice:
          'Aether Core v1.0.4 is deprecated and receives security patches only. Switch to v1.2.0 for current guidance.',
        summary: 'Initial round-robin control plane routing specification for Aether Core v1.0.4.',
        rawFormat: 'md',
        rawSource: `# Mesh Routing (v1.0.4)\nRound-robin routing table documentation for legacy clusters.`,
        sections: [
          {
            id: 'overview-104',
            heading: 'Round-Robin Dispatch',
            body: 'Aether Core v1.0.4 distributes requests evenly across registered worker pools without regional affinity or EWMA scoring.',
            admonition: {
              kind: 'deprecated',
              title: 'End-of-Life Notice',
              body: 'Migrate to v1.2.0 before Q2 2027 to retain automated cross-reference indexing.',
            },
          },
        ],
      },
    },
  },
  {
    id: 'aether-pipelines',
    projectId: 'aether-core',
    engine: 'zensical',
    category: 'Operations',
    title: 'Zero-Downtime Documentation Pipelines',
    path: 'docs/operations/doc-pipelines.md',
    readTimeMin: 4,
    symbols: ['PipelineGate', 'AtomicSymlink', 'CanaryProbe'],
    tags: ['zensical', 'ci-cd', 'rollback', 'indexing'],
    outboundRefs: [
      {
        refId: 'ref-nexus-edge',
        label: 'Nexus Edge Routing Contract',
        syntax: '[[openapi:nexus-gateway/routing]]',
        targetDocId: 'nexus-edge-contract',
        targetProjectId: 'nexus-gateway',
        targetEngine: 'openapi',
        targetVersion: 'v1.2.0',
        summary: 'Edge cache invalidation & atomic publish API.',
      },
    ],
    snapshots: {
      'v1.2.0': {
        version: 'v1.2.0',
        updatedAt: '2026-11-27',
        commitSha: '83a71d0',
        summary:
          'Automated multi-engine build orchestration, cross-reference validation gates, and atomic rollback guarantees for DocAtlas deployments.',
        rawFormat: 'md',
        rawSource: `# Zero-Downtime Documentation Pipelines\nEvery commit runs Sphinx, Zensical, and Cargo doc builders in isolated sandboxes before atomic pointer promotion.`,
        sections: [
          {
            id: 'pipeline-gates',
            heading: 'Validation Gates & Rollback Strategy',
            body: 'Before any documentation bundle reaches production traffic, the pipeline validates every cross-repository link, compiles the inverted search index, and runs a 30-second canary probe. If any check fails, the active symlink remains pinned to the last verified healthy release.',
            subsections: [
              {
                id: 'cross-ref-gate',
                heading: 'Cross-Repository Link Verification',
                body: 'Every intersphinx directive, rustdoc intra-doc link, and Zensical cross-reference is resolved against the target version inventory before search index compilation begins. Any dangling symbol fails the gate immediately without mutating production pointers.',
              },
              {
                id: 'atomic-rollback-mechanics',
                heading: 'Atomic Symlink Rollback',
                body: 'Immutable release bundles are stored in content-addressed object directories alongside their precomputed TF-IDF search shards. Rolling back swaps a single edge pointer and restores both rendered documentation and search indices within three seconds.',
              },
            ],
            admonition: {
              kind: 'tip',
              title: 'Immutable Artifact Retention',
              body: 'DocAtlas retains the last 25 healthy build artifacts per repository, enabling sub-3-second instant rollback without rebuilding.',
            },
            inlineRefs: ['ref-nexus-edge'],
          },
        ],
      },
      'v1.1.1': {
        version: 'v1.1.1',
        updatedAt: '2026-09-10',
        commitSha: '4c8e10b',
        versionNotice: 'Viewing v1.1.1 pipeline specification. Canary health probes were added in v1.2.0.',
        summary: 'Standard CI build pipeline for Aether Core v1.1.1.',
        rawFormat: 'md',
        rawSource: `# Documentation Pipelines (v1.1.1)\nManual rollback workflow prior to automated canary probes.`,
        sections: [
          {
            id: 'pipeline-111',
            heading: 'Standard Release Promotion',
            body: 'In v1.1.1, deployments promoted immediately after static HTML generation and required manual operator verification.',
          },
        ],
      },
    },
  },
  {
    id: 'helios-ringbuffer',
    projectId: 'helios-runtime',
    engine: 'cargo',
    category: 'Crate: helios_runtime::queue',
    title: 'Struct helios_runtime::RingBuffer',
    path: 'crates/helios-runtime/src/queue/ring_buffer.rs',
    readTimeMin: 7,
    symbols: ['RingBuffer', 'RingSlot', 'AcquireGuard', 'DrainIterator', 'ZeroCopySlice'],
    tags: ['cargo', 'rustdoc', 'lock-free', 'memory-safety'],
    outboundRefs: [
      {
        refId: 'ref-aether-routing',
        label: 'Aether Core Mesh Routing',
        syntax: '[`aether_core::MeshPolicy`]',
        targetDocId: 'aether-mesh-routing',
        targetProjectId: 'aether-core',
        targetEngine: 'zensical',
        targetVersion: 'v1.2.0',
        summary: 'Control plane consumer that swaps routing tables through RingBuffer.',
      },
      {
        refId: 'ref-helios-wal',
        label: 'helios_runtime::wal::SegmentWriter',
        syntax: '[`crate::wal::SegmentWriter`]',
        targetDocId: 'helios-wal-storage',
        targetProjectId: 'helios-runtime',
        targetEngine: 'cargo',
        targetVersion: 'v1.4.0',
        summary: 'Append-only WAL writer flushing committed RingBuffer batches.',
      },
    ],
    snapshots: {
      'v1.4.0': {
        version: 'v1.4.0',
        updatedAt: '2026-11-21',
        commitSha: 'e71b90f',
        summary:
          'Cache-line aligned SPSC/MPSC lock-free ring buffer providing bounded zero-copy frame handoff between network I/O and execution workers.',
        rawFormat: 'rs',
        rawSource: `//! Zero-copy bounded ring buffer for Helios Runtime v1.4.0.
//!
//! Integrates with [\`crate::wal::SegmentWriter\`] for durable batch commits.

#[repr(align(64))]
pub struct RingBuffer<T, const N: usize>
where
    T: Send + 'static,
{
    head: AtomicUsize,
    tail: AtomicUsize,
    slots: Box<[UnsafeCell<MaybeUninit<T>>; N]>,
}

impl<T: Send + 'static, const N: usize> RingBuffer<T, N> {
    /// Attempts to push an item without blocking.
    pub fn try_push(&self, item: T) -> Result<(), PushError<T>> { ... }
}`,
        sections: [
          {
            id: 'cargo-struct',
            heading: 'Crate Definition & Trait Bounds',
            body: 'Compiled with Cargo Docs (rustdoc) for Rust 1.82+. All public invariants enforce Send + Sync memory ordering with explicit Acquire/Release atomics.',
            cargoSymbols: [
              {
                kind: 'struct',
                signature: 'pub struct RingBuffer<T, const N: usize> where T: Send + \'static',
                stability: 'Stable',
                featureFlag: 'default, simd-batch',
                description:
                  'Cache-line padded lock-free bounded buffer with power-of-two compile-time capacity verification.',
                methods: [
                  {
                    signature: 'pub fn try_push(&self, value: T) -> Result<(), PushError<T>>',
                    summary: 'Enqueues a frame in O(1) wait-free time; returns the ownership of value if full.',
                  },
                  {
                    signature: 'pub fn drain_batch(&self, max: usize) -> DrainIterator<\'_, T, N>',
                    summary: 'Borrows a contiguous zero-copy slice of committed frames for WAL persistence.',
                  },
                  {
                    signature: 'pub fn capacity(&self) -> usize',
                    summary: 'Returns the compile-time constant N usable slot count.',
                  },
                ],
                sourceSnippet: `#[inline]
pub fn try_push(&self, value: T) -> Result<(), PushError<T>> {
    let tail = self.tail.load(Ordering::Relaxed);
    let next = (tail + 1) & (N - 1);
    if next == self.head.load(Ordering::Acquire) {
        return Err(PushError::Full(value));
    }
    unsafe { (*self.slots[tail].get()).write(value); }
    self.tail.store(next, Ordering::Release);
    Ok(())
}`,
              },
              {
                kind: 'trait',
                signature: 'pub trait ZeroCopyConsumer<T>: Send + Sync',
                stability: 'Feature-gated',
                featureFlag: 'feature = "io-uring"',
                description:
                  'Implemented by storage sinks and network dispatchers consuming ring slices without heap allocation.',
                methods: [
                  {
                    signature: 'fn consume_slice(&self, frames: &[T]) -> io::Result<usize>',
                    summary: 'Processes a batch of frames and returns the count eligible for head advancement.',
                  },
                ],
                sourceSnippet: `pub trait ZeroCopyConsumer<T>: Send + Sync {
    fn consume_slice(&self, frames: &[T]) -> io::Result<usize>;
}`,
              },
            ],
            inlineRefs: ['ref-aether-routing', 'ref-helios-wal'],
          },
          {
            id: 'safety-invariants',
            heading: 'Memory Ordering & Safety Guarantees',
            body: 'Because head and tail atomics are separated onto independent 64-byte cache lines, producer and consumer threads avoid false sharing under high core contention. When compiled with --features simd-batch, batch checksums run inside drain_batch.',
            subsections: [
              {
                id: 'acquire-release-pairing',
                heading: 'Acquire-Release Pairing',
                body: 'Producers write payloads into uninitialized slot storage before issuing a Release store to the tail index. Consumers read the tail with Acquire ordering before borrowing immutable slices, establishing a strict happens-before edge across CPU cores.',
              },
              {
                id: 'power-of-two-masking',
                heading: 'Compile-Time Bitmask Indexing',
                body: 'Enforcing power-of-two ring capacities lets index wraparound compile down to a single bitwise AND instruction instead of integer division, keeping enqueue latency predictable at sub-20 nanoseconds per frame.',
              },
            ],
            admonition: {
              kind: 'note',
              title: 'Const Generic Requirement',
              body: 'N must be a power of two. Non-power-of-two capacities fail at compile time via const_assert!.',
            },
          },
        ],
      },
      'v1.2.0': {
        version: 'v1.2.0',
        updatedAt: '2026-08-30',
        commitSha: 'a29d44e',
        versionNotice:
          'Viewing Helios Runtime v1.2.0. Const-generic RingBuffer<T, const N: usize> and simd-batch arrived in v1.4.0.',
        summary: 'Heap-sized lock-free ring buffer in Helios Runtime v1.2.0.',
        rawFormat: 'rs',
        rawSource: `pub struct RingBuffer<T: Send> { capacity: usize }`,
        sections: [
          {
            id: 'cargo-struct-120',
            heading: 'Crate Definition (v1.2.0)',
            body: 'In v1.2.0, capacity was supplied at runtime via RingBuffer::with_capacity(usize). Upgrade to v1.4.0 for compile-time const generic mask optimization.',
            cargoSymbols: [
              {
                kind: 'struct',
                signature: 'pub struct RingBuffer<T: Send>',
                stability: 'Stable',
                description: 'Runtime-sized lock-free queue.',
                methods: [
                  {
                    signature: 'pub fn with_capacity(cap: usize) -> Self',
                    summary: 'Allocates a ring buffer rounded up to the next power of two.',
                  },
                ],
                sourceSnippet: `pub fn with_capacity(cap: usize) -> Self { ... }`,
              },
            ],
            inlineRefs: ['ref-aether-routing'],
          },
        ],
      },
      'v1.1.1': {
        version: 'v1.1.1',
        updatedAt: '2026-05-19',
        commitSha: '7d3c28a',
        versionNotice: 'Viewing Helios Runtime v1.1.1. Consider upgrading to v1.4.0.',
        summary: 'Mutex-backed bounded queue prior to the v1.2.0 lock-free rewrite.',
        rawFormat: 'rs',
        rawSource: `pub struct RingBuffer<T>(parking_lot::Mutex<VecDeque<T>>);`,
        sections: [
          {
            id: 'cargo-struct-111',
            heading: 'Legacy Queue (v1.1.1)',
            body: 'v1.1.1 relied on parking_lot::Mutex for multi-producer synchronization.',
          },
        ],
      },
    },
  },
  {
    id: 'helios-wal-storage',
    projectId: 'helios-runtime',
    engine: 'cargo',
    category: 'Crate: helios_runtime::wal',
    title: 'Module helios_runtime::wal::SegmentWriter',
    path: 'crates/helios-runtime/src/wal/segment_writer.rs',
    readTimeMin: 5,
    symbols: ['SegmentWriter', 'WalFrame', 'Crc32cChecksum'],
    tags: ['cargo', 'rustdoc', 'wal', 'storage'],
    outboundRefs: [
      {
        refId: 'ref-helios-ring-back',
        label: 'helios_runtime::RingBuffer',
        syntax: '[`crate::queue::RingBuffer`]',
        targetDocId: 'helios-ringbuffer',
        targetProjectId: 'helios-runtime',
        targetEngine: 'cargo',
        targetVersion: 'v1.4.0',
        summary: 'Upstream ring buffer feeding zero-copy frames to SegmentWriter.',
      },
    ],
    snapshots: {
      'v1.4.0': {
        version: 'v1.4.0',
        updatedAt: '2026-11-20',
        commitSha: 'e71b90f',
        summary: 'Crash-consistent write-ahead log segment writer with hardware CRC32C framing and io_uring group commits.',
        rawFormat: 'rs',
        rawSource: `pub struct SegmentWriter { dir: PathBuf, sync_policy: SyncPolicy }`,
        sections: [
          {
            id: 'wal-struct',
            heading: 'SegmentWriter API',
            body: 'Drains committed frame slices from RingBuffer and appends 4KB-aligned direct I/O blocks with monotonic sequence IDs.',
            subsections: [
              {
                id: 'group-commit-flushing',
                heading: 'io_uring Group Commit Flushing',
                body: 'Multiple concurrent producers coalesce into a single submission queue entry before invoking fdatasync, amortizing NVMe barrier overhead across high-throughput telemetry bursts without sacrificing durability guarantees.',
              },
            ],
            cargoSymbols: [
              {
                kind: 'struct',
                signature: 'pub struct SegmentWriter',
                stability: 'Stable',
                featureFlag: 'feature = "io-uring"',
                description: 'Manages active WAL segment rotation and fsync group commits.',
                methods: [
                  {
                    signature: 'pub fn append_batch(&mut self, frames: &[WalFrame]) -> io::Result<u64>',
                    summary: 'Writes and checksums a batch, returning the durable commit LSN.',
                  },
                ],
                sourceSnippet: `pub fn append_batch(&mut self, frames: &[WalFrame]) -> io::Result<u64> {
    let lsn = self.next_lsn.fetch_add(frames.len() as u64, Ordering::SeqCst);
    self.ring_submit(frames, lsn)?;
    Ok(lsn)
}`,
              },
            ],
            inlineRefs: ['ref-helios-ring-back'],
          },
        ],
      },
      'v1.2.0': {
        version: 'v1.2.0',
        updatedAt: '2026-08-30',
        commitSha: 'a29d44e',
        versionNotice: 'Viewing Helios Runtime v1.2.0. io_uring group commits were introduced in v1.4.0.',
        summary: 'POSIX pwritev segment writer for Helios Runtime v1.2.0.',
        rawFormat: 'rs',
        rawSource: `pub struct SegmentWriter { fd: RawFd }`,
        sections: [
          {
            id: 'wal-120',
            heading: 'POSIX SegmentWriter (v1.2.0)',
            body: 'Uses synchronous pwritev + fdatasync per batch commit.',
          },
        ],
      },
    },
  },
  {
    id: 'pypulse-telemetry-client',
    projectId: 'pypulse-sdk',
    engine: 'sphinx',
    category: 'API Reference (autodoc)',
    title: 'pypulse.client.TelemetryClient',
    path: 'docs/source/reference/telemetry_client.rst',
    readTimeMin: 6,
    symbols: ['TelemetryClient', 'BatchConfig', 'emit_histogram', 'flush_async'],
    tags: ['sphinx', 'rst', 'python', 'intersphinx', 'telemetry'],
    outboundRefs: [
      {
        refId: 'ref-aether-routing',
        label: 'Aether Core Mesh Routing',
        syntax: ':ref:`aether:mesh-routing`',
        targetDocId: 'aether-mesh-routing',
        targetProjectId: 'aether-core',
        targetEngine: 'zensical',
        targetVersion: 'v1.2.0',
        summary: 'Control plane policy engine consuming PyPulse latency histograms.',
      },
      {
        refId: 'ref-nexus-edge',
        label: 'Nexus Edge Routing Contract',
        syntax: ':http:post:`/v1/telemetry/ingest`',
        targetDocId: 'nexus-edge-contract',
        targetProjectId: 'nexus-gateway',
        targetEngine: 'openapi',
        targetVersion: 'v1.2.0',
        summary: 'Gateway ingestion endpoint authenticated via scoped bearer tokens.',
      },
    ],
    snapshots: {
      'v3.2.0': {
        version: 'v3.2.0',
        updatedAt: '2026-11-26',
        commitSha: 'c40f12d',
        summary:
          'Sphinx autodoc reference for the asynchronous TelemetryClient, structured batch flushers, and intersphinx cross-repository links.',
        rawFormat: 'rst',
        rawSource: `pypulse.client.TelemetryClient
==============================

.. autoclass:: pypulse.client.TelemetryClient
   :members: emit_histogram, flush_async
   :show-inheritance:

   Asynchronous client streaming latency histograms to :ref:\`aether:mesh-routing\`.

   .. note::
      Requires Python 3.10+ and \`\`httpx[http2]\`\` for multiplexed gRPC/HTTP2 streams.`,
        sections: [
          {
            id: 'sphinx-autoclass',
            heading: 'Sphinx Autodoc Class Specification',
            body: 'Generated from Python type annotations and Google-style docstrings using Sphinx 8.1 with intersphinx mappings to Aether Core and Nexus Gateway.',
            subsections: [
              {
                id: 'adaptive-backpressure',
                heading: 'Adaptive Backpressure & Jitter',
                body: 'When Nexus Gateway signals HTTP 429 or elevated ingestion latency, TelemetryClient applies bounded exponential backoff with decorrelated jitter while dropping only the oldest buffered histograms beyond max_events.',
              },
              {
                id: 'intersphinx-inventory',
                heading: 'Intersphinx Inventory Resolution',
                body: 'Cross-repository references like :ref:`aether:mesh-routing` resolve at build time using signed objects.inv manifests published by Aether Core, guaranteeing version-pinned navigation across Sphinx and Zensical portals.',
              },
            ],
            sphinxMembers: [
              {
                directive: 'class',
                qualifiedName: 'pypulse.client.TelemetryClient',
                signature: '(endpoint: str, api_token: str, batch: BatchConfig | None = None)',
                summary:
                  'Manages an HTTP/2 connection pool with adaptive backpressure and automatic retry jitter.',
                intersphinxRef: 'intersphinx -> aether:v1.2.0/mesh-routing',
                params: [
                  { name: 'endpoint', type: 'str', description: 'Base URL of the Nexus Gateway ingestion cluster.' },
                  { name: 'api_token', type: 'str', description: 'Scoped bearer credential for telemetry write access.' },
                  { name: 'batch', type: 'BatchConfig | None', description: 'Optional flush interval and max payload byte threshold.' },
                ],
                returns: {
                  type: 'TelemetryClient',
                  description: 'Async context manager supporting `async with TelemetryClient(...) as client:`.',
                },
                raises: [
                  { type: 'pypulse.errors.AuthScopeError', description: 'Raised when the token lacks `telemetry:write` scope.' },
                ],
              },
              {
                directive: 'method',
                qualifiedName: 'TelemetryClient.emit_histogram',
                signature: '(metric: str, value_ms: float, labels: dict[str, str] | None = None) -> None',
                summary:
                  'Records a single latency observation into the local HDR histogram buffer without awaiting network I/O.',
                params: [
                  { name: 'metric', type: 'str', description: 'Dot-delimited metric name, e.g. `mesh.dispatch.latency`.' },
                  { name: 'value_ms', type: 'float', description: 'Observed duration in milliseconds.' },
                  { name: 'labels', type: 'dict[str, str] | None', description: 'Low-cardinality region and service tags.' },
                ],
                returns: { type: 'None', description: 'Buffered locally until flush threshold or explicit flush_async().' },
              },
            ],
            codeTabs: [
              {
                label: 'Python (async)',
                language: 'python',
                code: `from pypulse.client import TelemetryClient, BatchConfig

async with TelemetryClient(
    endpoint="https://gateway.internal",
    api_token=os.environ["PYPULSE_TOKEN"],
    batch=BatchConfig(flush_interval_ms=250, max_events=512),
) as client:
    client.emit_histogram("mesh.dispatch.latency", 4.82, {"region": "eu-west-2"})
    await client.flush_async()`,
              },
            ],
            inlineRefs: ['ref-aether-routing', 'ref-nexus-edge'],
          },
        ],
      },
      'v3.1.4': {
        version: 'v3.1.4',
        updatedAt: '2026-09-04',
        commitSha: '8a1e67c',
        versionNotice: 'Viewing PyPulse SDK v3.1.4. HTTP/2 multiplexing and BatchConfig were introduced in v3.2.0.',
        summary: 'Sphinx reference for PyPulse SDK v3.1.4.',
        rawFormat: 'rst',
        rawSource: `.. autoclass:: pypulse.client.TelemetryClient\n   Legacy HTTP/1.1 telemetry emitter.`,
        sections: [
          {
            id: 'sphinx-314',
            heading: 'TelemetryClient (v3.1.4)',
            body: 'In v3.1.4, TelemetryClient flushed synchronously on each batch interval over HTTP/1.1 keep-alive connections.',
            sphinxMembers: [
              {
                directive: 'class',
                qualifiedName: 'pypulse.client.TelemetryClient',
                signature: '(endpoint: str, api_token: str, flush_sec: float = 1.0)',
                summary: 'HTTP/1.1 telemetry client.',
                params: [
                  { name: 'endpoint', type: 'str', description: 'Gateway base URL.' },
                  { name: 'api_token', type: 'str', description: 'Bearer token.' },
                  { name: 'flush_sec', type: 'float', description: 'Flush interval in seconds.' },
                ],
              },
            ],
          },
        ],
      },
      'v2.8.0': {
        version: 'v2.8.0',
        updatedAt: '2026-04-11',
        commitSha: '3f5b219',
        versionNotice: 'PyPulse SDK v2.8.0 is deprecated (Python 3.9 legacy series). Upgrade to v3.2.0.',
        summary: 'Legacy synchronous TelemetryClient for PyPulse v2.8.0.',
        rawFormat: 'rst',
        rawSource: `.. deprecated:: 2.8.0\n   Migrate to async TelemetryClient in v3.x.`,
        sections: [
          {
            id: 'sphinx-280',
            heading: 'Synchronous Client (Deprecated)',
            body: 'The v2.8.0 synchronous urllib3 client has reached end-of-life.',
          },
        ],
      },
    },
  },
  {
    id: 'nexus-edge-contract',
    projectId: 'nexus-gateway',
    engine: 'openapi',
    category: 'Edge Contracts',
    title: 'Nexus Edge Admission & Ingestion Contract',
    path: 'spec/openapi-v1.2.yaml',
    readTimeMin: 5,
    symbols: ['POST /v1/telemetry/ingest', 'GET /v1/routes/active', 'POST /v1/deployments/rollback'],
    tags: ['openapi', 'rest', 'grpc', 'gateway'],
    outboundRefs: [
      {
        refId: 'ref-aether-routing',
        label: 'Aether Core Mesh Routing',
        syntax: 'x-docatlas-ref: aether-core/mesh-routing',
        targetDocId: 'aether-mesh-routing',
        targetProjectId: 'aether-core',
        targetEngine: 'zensical',
        targetVersion: 'v1.2.0',
        summary: 'Upstream routing policy table synchronized by Nexus Gateway.',
      },
    ],
    snapshots: {
      'v1.2.0': {
        version: 'v1.2.0',
        updatedAt: '2026-11-30',
        commitSha: 'd88e51b',
        summary:
          'Canonical OpenAPI 3.1 contract governing telemetry ingestion, active mesh route introspection, and atomic documentation rollback webhooks.',
        rawFormat: 'md',
        rawSource: `openapi: 3.1.0\ninfo:\n  title: Nexus Gateway\n  version: 1.2.0`,
        sections: [
          {
            id: 'contract-auth',
            heading: 'Authentication & Rate Guarantees',
            body: 'All public endpoints enforce short-lived JWT bearer tokens signed via Ed25519 keys. Internal service-to-service traffic between Aether Core and Helios Runtime uses mutual TLS with SPIFFE identities.',
            subsections: [
              {
                id: 'ed25519-key-rotation',
                heading: 'Ed25519 Signing Key Rotation',
                body: 'Gateway edge PoPs poll the JWKS endpoint every 60 seconds and cache up to three active key IDs concurrently so zero-downtime key rotations never invalidate in-flight PyPulse SDK batches.',
              },
              {
                id: 'idempotency-and-quotas',
                heading: 'Idempotency Keys & Burst Quotas',
                body: 'Ingestion calls supplying X-Idempotency-Key are deduplicated across a 5-minute sliding window, protecting downstream EWMA routing accumulators from double-counting retried telemetry payloads.',
              },
            ],
            admonition: {
              kind: 'note',
              title: 'Interactive API Explorer Available',
              body: 'Open the API Reference workspace tab to execute sandboxed requests or auto-generate endpoints from OpenAPI, Sphinx, or Rustdoc sources.',
            },
            inlineRefs: ['ref-aether-routing'],
          },
        ],
      },
      'v1.1.1': {
        version: 'v1.1.1',
        updatedAt: '2026-09-18',
        commitSha: '5a2c90e',
        versionNotice: 'Viewing Nexus Gateway v1.1.1. Ed25519 JWT signing replaced HS256 in v1.2.0.',
        summary: 'OpenAPI 3.0 contract for Nexus Gateway v1.1.1.',
        rawFormat: 'md',
        rawSource: `openapi: 3.0.3\ninfo:\n  title: Nexus Gateway\n  version: 1.1.1`,
        sections: [
          {
            id: 'contract-111',
            heading: 'Legacy Authentication (v1.1.1)',
            body: 'v1.1.1 supported HMAC-SHA256 bearer tokens and static routing queries.',
          },
        ],
      },
    },
  },
  {
    id: 'nexus-rate-limiter',
    projectId: 'nexus-gateway',
    engine: 'openapi',
    category: 'Edge Contracts',
    title: 'API Rate Limiter, Tier Quotas & 429 Handling',
    path: 'docs/gateway/rate-limiter.md',
    readTimeMin: 6,
    symbols: [
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
      'Retry-After',
      '429 Too Many Requests',
    ],
    tags: ['rate-limiter', 'quotas', 'headers', '429', 'openapi', 'gateway'],
    outboundRefs: [
      {
        refId: 'ref-nexus-admission',
        label: 'Nexus Edge Admission & Ingestion Contract',
        syntax: '[[openapi:nexus-gateway/admission]]',
        targetDocId: 'nexus-edge-contract',
        targetProjectId: 'nexus-gateway',
        targetEngine: 'openapi',
        targetVersion: 'v1.2.0',
        summary: 'Authentication scopes and idempotency windows for Nexus Gateway endpoints.',
      },
      {
        refId: 'ref-pypulse-backpressure',
        label: 'pypulse.client.TelemetryClient',
        syntax: '[[sphinx:pypulse.client.TelemetryClient]]',
        targetDocId: 'pypulse-telemetry-client',
        targetProjectId: 'pypulse-sdk',
        targetEngine: 'sphinx',
        targetVersion: 'v3.2.0',
        summary: 'SDK batching and automatic adaptive backoff when HTTP 429 is returned.',
      },
    ],
    snapshots: {
      'v1.2.0': {
        version: 'v1.2.0',
        updatedAt: '2026-12-03',
        commitSha: 'd88e51b',
        summary:
          'Complete reference for Nexus Gateway tier rate limits, X-RateLimit-Remaining response headers, weighted endpoint costs, and 429 Too Many Requests recovery strategies.',
        rawFormat: 'md',
        rawSource: `# API Rate Limiter, Tier Quotas & 429 Handling

Nexus Gateway enforces rolling 60-second weighted token-bucket quotas per API key tier:

| Tier | Requests / min | Burst Capacity | Daily Quota | Concurrent Streams |
| :--- | ---: | ---: | ---: | ---: |
| Developer (Free) | 60 | 20 | 10,000 | 4 |
| Pro | 600 | 150 | 250,000 | 24 |
| Scale | 3,000 | 750 | 2,500,000 | 100 |
| Enterprise | 15,000 | 3,500 | 25,000,000 | 500 |

## Response Headers
- \`X-RateLimit-Limit\`: Max weighted units per 60-second window.
- \`X-RateLimit-Remaining\`: Remaining weighted units in the active window.
- \`X-RateLimit-Reset\`: UTC Unix epoch timestamp when capacity resets.
- \`Retry-After\`: Seconds to wait on \`429 Too Many Requests\`.`,
        sections: [
          {
            id: 'tier-limits',
            heading: 'Tier Limits & Weighted Quotas',
            body: 'Nexus Gateway meters API traffic using a 60-second sliding token bucket scoped to each authenticated token. Developer (Free) allows 60 units/min (burst 20, 10,000/day), Pro allows 600 units/min (burst 150, 250,000/day), Scale allows 3,000 units/min (burst 750, 2.5M/day), and Enterprise provides dedicated partitions starting at 15,000 units/min (burst 3,500, 25M/day).',
            subsections: [
              {
                id: 'endpoint-cost-weights',
                heading: 'Endpoint Request Cost Weights',
                body: 'Read endpoints such as GET /v1/routes/active consume 1 unit per call. Batched telemetry writes on POST /v1/telemetry/ingest consume 2 units per payload (supporting up to 500 histogram samples per batch), while control-plane mutations like POST /v1/deployments/rollback consume 5 units.',
              },
            ],
            admonition: {
              kind: 'tip',
              title: 'Interactive Rate Limit Simulator',
              body: 'Switch to the API Reference -> Rate Limits tab to interactively simulate tier bursts, inspect live X-RateLimit-Remaining headers, and copy language-specific backoff handlers.',
            },
            inlineRefs: ['ref-nexus-admission'],
          },
          {
            id: 'rate-limit-headers',
            heading: 'Rate Limit Response Headers',
            body: 'Every HTTP response includes X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Policy, and X-RateLimit-Scope. Clients should track X-RateLimit-Remaining continuously and begin pacing worker concurrency once remaining quota falls below 10% of the active window ceiling.',
            subsections: [
              {
                id: 'x-ratelimit-remaining',
                heading: 'Reading X-RateLimit-Remaining & Retry-After',
                body: 'When X-RateLimit-Remaining reaches 0, subsequent requests fail immediately at the edge with HTTP 429 Too Many Requests and include a Retry-After header specifying the minimum number of seconds before tokens replenish.',
              },
            ],
          },
          {
            id: 'http-429-examples',
            heading: '429 Too Many Requests Response Examples',
            body: 'Throttled responses return RFC 9457 application/problem+json payloads alongside exact header telemetry so observability agents and SDK retries can recover cleanly without thundering-herd spikes.',
            codeTabs: [
              {
                label: 'HTTP 429 Wire Response',
                language: 'http',
                code: `HTTP/2 429 Too Many Requests
Content-Type: application/problem+json; charset=utf-8
X-RateLimit-Limit: 600
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1797024060
X-RateLimit-Policy: 600;w=60;burst=150;tier="pro"
X-RateLimit-Scope: token:org_docatlas_pro
Retry-After: 24

{
  "type": "https://docs.docatlas.dev/errors/rate-limit-exceeded",
  "title": "Too Many Requests",
  "status": 429,
  "code": "RATE_LIMIT_EXCEEDED",
  "detail": "Tier \\"Pro\\" quota of 600 weighted units per 60s window has been exhausted on /v1/telemetry/ingest. Retry after 24 seconds.",
  "instance": "/v1/telemetry/ingest",
  "rate_limit": {
    "tier": "pro",
    "limit": 600,
    "remaining": 0,
    "retry_after_seconds": 24,
    "reset_at": 1797024060
  }
}`,
              },
              {
                label: 'TypeScript Backoff',
                language: 'typescript',
                code: `async function fetchWithRetry(url: string, init: RequestInit, maxRetries = 4) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const res = await fetch(url, init);
    if (res.status !== 429) return res;

    const retryAfter = Number(res.headers.get('Retry-After') ?? 2 ** attempt);
    const jitterMs = Math.floor(100 + Math.random() * 350);
    await new Promise((r) => setTimeout(r, retryAfter * 1000 + jitterMs));
  }
  throw new Error('429 Too Many Requests: retry limit reached');
}`,
              },
              {
                label: 'Python Backoff',
                language: 'python',
                code: `import random, time, httpx

def post_with_backoff(url: str, payload: dict, token: str):
    for attempt in range(4):
        resp = httpx.post(url, json=payload, headers={"Authorization": f"Bearer {token}"})
        if resp.status_code != 429:
            resp.raise_for_status()
            return resp.json()
        wait = float(resp.headers.get("Retry-After", 2 ** attempt))
        time.sleep(wait + random.uniform(0.1, 0.45))
    raise RuntimeError("429 Too Many Requests")`,
              },
            ],
            inlineRefs: ['ref-pypulse-backpressure'],
          },
        ],
      },
      'v1.1.1': {
        version: 'v1.1.1',
        updatedAt: '2026-09-18',
        commitSha: '5a2c90e',
        versionNotice:
          'Viewing Nexus Gateway v1.1.1 rate limits. Weighted endpoint costs and X-RateLimit-Policy were introduced in v1.2.0.',
        summary: 'Fixed-window rate limiting rules for Nexus Gateway v1.1.1.',
        rawFormat: 'md',
        rawSource: `# API Rate Limiter (v1.1.1)\n\nFixed 60-second counters with X-RateLimit-Remaining and Retry-After headers.`,
        sections: [
          {
            id: 'tier-limits-111',
            heading: 'Fixed-Window Quotas (v1.1.1)',
            body: 'v1.1.1 enforced flat per-request counters (60/min Free, 500/min Pro, 2,000/min Scale) with X-RateLimit-Remaining and Retry-After on HTTP 429 responses.',
          },
        ],
      },
    },
  },
];

export const INITIAL_API_ENDPOINTS: ApiEndpoint[] = [
  {
    id: 'ep-ingest-telemetry',
    projectId: 'nexus-gateway',
    version: 'v1.2.0',
    method: 'POST',
    path: '/v1/telemetry/ingest',
    summary: 'Ingest batched latency histograms',
    description: 'Accepts compressed HDR histogram payloads emitted by PyPulse SDK v3.2+ and routes aggregates into Aether Core EWMA tables.',
    sourceEngine: 'openapi',
    sourceOrigin: 'spec/openapi-v1.2.yaml',
    auth: 'Bearer JWT (telemetry:write)',
    relatedDocId: 'pypulse-telemetry-client',
    params: [
      { name: 'X-Idempotency-Key', in: 'header', type: 'uuid', required: true, description: 'Deduplication key for retries.', example: '8b2e4d10-3f1c-4e89-9a22' },
      { name: 'region', in: 'query', type: 'string', required: false, description: 'Originating edge zone.', example: 'eu-west-2' },
    ],
    requestExample: JSON.stringify(
      {
        service: 'checkout-edge',
        window_ms: 250,
        samples: [{ metric: 'mesh.dispatch.latency', p50: 3.1, p99: 11.4, count: 412 }],
      },
      null,
      2
    ),
    responseStatus: 202,
    responseExample: JSON.stringify(
      { accepted: true, batchId: 'bch_9041f8c', routedTo: 'aether-core@v1.2.0', ingestedSamples: 412 },
      null,
      2
    ),
  },
  {
    id: 'ep-routes-active',
    projectId: 'nexus-gateway',
    version: 'v1.2.0',
    method: 'GET',
    path: '/v1/routes/active',
    summary: 'Inspect active EWMA mesh routes',
    description: 'Returns the currently signed consistent hash ring weights published by Aether Core.',
    sourceEngine: 'openapi',
    sourceOrigin: 'spec/openapi-v1.2.yaml',
    auth: 'Bearer JWT (mesh:read)',
    relatedDocId: 'aether-mesh-routing',
    params: [
      { name: 'cluster', in: 'query', type: 'string', required: true, description: 'Cluster identifier.', example: 'prod-eu-01' },
      { name: 'include_draining', in: 'query', type: 'boolean', required: false, description: 'Include draining zones.', example: 'true' },
    ],
    responseStatus: 200,
    responseExample: JSON.stringify(
      {
        revision: 42,
        policy: 'ewma-consistent-hash',
        zones: [
          { zone: 'eu-west-2', weight: 0.62, p99Ms: 4.8, state: 'healthy' },
          { zone: 'us-east-1', weight: 0.38, p99Ms: 8.2, state: 'healthy' },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'ep-routes-v111',
    projectId: 'nexus-gateway',
    version: 'v1.1.1',
    method: 'GET',
    path: '/v1/routes/static',
    summary: 'Fetch static fallback pool table',
    description: 'Legacy v1.1.1 endpoint returning static integer weights before EWMA failover budgets.',
    sourceEngine: 'openapi',
    sourceOrigin: 'spec/openapi-v1.1.1.yaml',
    auth: 'HS256 Token',
    deprecated: true,
    relatedDocId: 'aether-mesh-routing',
    params: [
      { name: 'cluster', in: 'query', type: 'string', required: true, description: 'Cluster identifier.', example: 'prod-eu-01' },
    ],
    responseStatus: 200,
    responseExample: JSON.stringify(
      { revision: 19, policy: 'static-weighted', primary: 'us-east-1', secondary: 'eu-west-1' },
      null,
      2
    ),
  },
  {
    id: 'ep-helios-stats',
    projectId: 'helios-runtime',
    version: 'v1.4.0',
    method: 'GET',
    path: '/internal/ringbuffer/metrics',
    summary: 'Read zero-copy ring buffer watermark',
    description: 'Auto-generated from Rustdoc #[route] macros inside helios_runtime::admin.',
    sourceEngine: 'cargo',
    sourceOrigin: 'crates/helios-runtime/src/admin.rs',
    auth: 'mTLS SPIFFE',
    relatedDocId: 'helios-ringbuffer',
    params: [
      { name: 'shard', in: 'query', type: 'u16', required: false, description: 'Worker thread shard index.', example: '0' },
    ],
    responseStatus: 200,
    responseExample: JSON.stringify(
      { shard: 0, capacity: 65536, occupancy: 1284, simdBatchEnabled: true, walCommitLsn: 9948120 },
      null,
      2
    ),
  },
  {
    id: 'ep-deployments-rollback',
    projectId: 'aether-core',
    version: 'v1.2.0',
    method: 'POST',
    path: '/v1/deployments/{projectId}/rollback',
    summary: 'Execute atomic documentation rollback',
    description: 'Swaps the production symlink pointer back to the last verified healthy release artifact.',
    sourceEngine: 'zensical',
    sourceOrigin: 'docs/operations/doc-pipelines.md',
    auth: 'Bearer JWT (deploy:admin)',
    relatedDocId: 'aether-pipelines',
    params: [
      { name: 'projectId', in: 'path', type: 'string', required: true, description: 'Repository identifier.', example: 'aether-core' },
      { name: 'targetReleaseId', in: 'body', type: 'string', required: false, description: 'Optional specific healthy artifact ID.', example: 'dep-901' },
    ],
    requestExample: JSON.stringify({ targetReleaseId: 'dep-901', reason: 'Canary cross-ref gate failure' }, null, 2),
    responseStatus: 200,
    responseExample: JSON.stringify(
      { rolledBack: true, activeReleaseId: 'dep-901', activeVersion: 'v1.2.0', swapDurationMs: 142 },
      null,
      2
    ),
  },
];

export const INITIAL_DIAGRAMS: DiagramItem[] = [
  {
    id: 'diag-system-arch',
    title: 'Multi-Repo System Architecture',
    projectId: 'aether-core',
    kind: 'architecture',
    version: 'v1.2.0',
    description:
      'End-to-end runtime and documentation boundary spanning PyPulse SDK, Nexus Gateway, Aether Core control plane, and Helios Runtime.',
    updatedAt: '2026-11-30',
    linkedDocIds: ['aether-mesh-routing', 'helios-ringbuffer', 'pypulse-telemetry-client', 'nexus-edge-contract'],
    tags: ['Aether Core', 'Nexus Gateway', 'Helios Runtime', 'PyPulse SDK'],
    mermaidCode: `flowchart TB
  subgraph Clients["Client & Edge Layer"]
    direction LR
    PY["PyPulse SDK v3.2 (Sphinx)"] -->|"HTTP/2 Histograms"| GW["Nexus Gateway v1.2 (OpenAPI 3.1)"]
  end

  subgraph Control["Control Plane (Zensical)"]
    direction LR
    CP["Aether Core v1.2"] -.->|"Cross-Ref Graph"| IDX["DocAtlas Search Indexer"]
  end

  subgraph Data["Execution Engine (Cargo Docs)"]
    direction LR
    RB["Helios RingBuffer v1.4"] -->|"io_uring Batch"| WAL["WAL SegmentWriter"]
  end

  GW -->|"Signed Route Sync"| CP
  CP -->|"Zero-Copy Slots"| RB`,
  },
  {
    id: 'diag-failover-seq',
    title: 'Adaptive Failover & Rollback Sequence',
    projectId: 'nexus-gateway',
    kind: 'sequence',
    version: 'v1.2.0',
    description:
      'Sequence diagram tracing latency anomaly detection, EWMA weight recomputation, and zero-downtime route cutover.',
    updatedAt: '2026-11-28',
    linkedDocIds: ['aether-mesh-routing', 'nexus-edge-contract'],
    tags: ['Nexus Gateway', 'Aether Core', 'Failover', 'EWMA'],
    mermaidCode: `sequenceDiagram
  autonumber
  participant SDK as PyPulse SDK
  participant GW as Nexus Gateway
  participant CP as Aether Core
  participant RT as Helios Runtime

  SDK->>GW: POST /v1/telemetry/ingest (p99=142ms)
  GW->>CP: Forward zone health delta
  CP->>CP: Evaluate failover_budget (0.015)
  alt Budget Exceeded
    CP->>RT: Acquire RingBuffer barrier
    RT-->>CP: Commit LSN #9948120
    CP->>GW: Broadcast signed table rev 42
    GW-->>SDK: 202 Accepted (shift -> eu-west-2)
  else Within Budget
    CP-->>GW: Keep active weights
  end`,
  },
  {
    id: 'diag-doc-pipeline',
    title: 'Documentation Build, Index & Rollback Pipeline',
    projectId: 'aether-core',
    kind: 'dataflow',
    version: 'v1.2.0',
    description:
      'Automated CI/CD flow compiling Sphinx, Zensical, and Cargo docs with cross-reference verification and automatic rollback protection.',
    updatedAt: '2026-12-01',
    linkedDocIds: ['aether-pipelines', 'helios-wal-storage'],
    tags: ['Aether Core', 'CI/CD', 'Cross-Ref', 'Canary'],
    mermaidCode: `flowchart TD
  GIT["Git Push / Tag"] --> BUILD{"Parallel Doc Builders"}
  BUILD --> Z["Zensical Markdown"]
  BUILD --> S["Sphinx + Intersphinx"]
  BUILD --> C["Cargo Docs (rustdoc)"]
  Z --> XREF["Cross-Reference Validator"]
  S --> XREF
  C --> XREF
  XREF -->|"0 Broken Links"| IDX["Inverted Search Indexer"]
  XREF -->|"Broken Links Found"| FAIL["Abort & Retain Healthy Symlink"]
  IDX --> CANARY["30s Canary Edge Probe"]
  CANARY -->|"HTTP 200 Nominal"| LIVE["Atomic Production Swap"]
  CANARY -->|"Probe Degraded"| RB["Instant Rollback to Last Healthy"]`,
  },
  {
    id: 'diag-helios-wal',
    title: 'Helios Zero-Copy RingBuffer & WAL Storage',
    projectId: 'helios-runtime',
    kind: 'architecture',
    version: 'v1.4.0',
    description:
      'Memory-aligned SPSC/MPSC ring buffer dispatch flowing into io_uring group-committed write-ahead log segments.',
    updatedAt: '2026-11-24',
    linkedDocIds: ['helios-ringbuffer', 'helios-wal-storage'],
    tags: ['Helios Runtime', 'Zero-Copy', 'WAL', 'io_uring'],
    mermaidCode: `flowchart LR
  IN["Ingress Frame Slice"] -->|"Acquire/Release"| RB["RingBuffer<T, 65536>"]
  RB -->|"Bitmask Slot"| BATCH["Group Commit Batcher"]
  BATCH -->|"4KB Aligned"| IO["Linux io_uring SQ"]
  IO -->|"CRC32C Flush"| WAL["WAL SegmentWriter"]
  WAL -->|"Monotonic LSN"| ACK["Durable Commit Ack"]`,
  },
  {
    id: 'diag-pypulse-backpressure',
    title: 'PyPulse Async Telemetry Backpressure Flow',
    projectId: 'pypulse-sdk',
    kind: 'dataflow',
    version: 'v3.2.0',
    description:
      'Bounded asyncio queue watermarks, Pydantic v2 validation, and jittered retry flow into Nexus Gateway admission endpoints.',
    updatedAt: '2026-11-26',
    linkedDocIds: ['pypulse-telemetry-client', 'nexus-edge-contract'],
    tags: ['PyPulse SDK', 'Nexus Gateway', 'Backpressure', 'Telemetry'],
    mermaidCode: `flowchart LR
  APP["Python Async App"] -->|"Pydantic v2"| Q["Bounded asyncio.Queue"]
  Q -->|"Below Watermark"| FLUSH["HTTP/2 Batch Flush"]
  Q -->|"High Watermark"| DROP["Adaptive Sample & Jitter"]
  FLUSH -->|"Ed25519 Signed"| GW["Nexus Gateway /v1/ingest"]
  GW -->|"HTTP 429"| BACKOFF["Exponential Backoff"]
  BACKOFF --> Q`,
  },
];

export const INITIAL_DEP_NODES: DependencyNode[] = [
  {
    id: 'node-pypulse',
    label: 'pypulse-sdk',
    projectId: 'pypulse-sdk',
    engine: 'sphinx',
    version: 'v3.2.0',
    layer: 'client',
    x: 115,
    y: 135,
    docId: 'pypulse-telemetry-client',
    status: 'synced',
    description: 'Python telemetry SDK consuming Nexus Gateway HTTP/2 endpoints and intersphinx symbols.',
  },
  {
    id: 'node-nexus',
    label: 'nexus-gateway',
    projectId: 'nexus-gateway',
    engine: 'openapi',
    version: 'v1.2.0',
    layer: 'gateway',
    x: 375,
    y: 135,
    docId: 'nexus-edge-contract',
    status: 'synced',
    description: 'Edge REST/gRPC admission gateway validating bearer tokens and route tables.',
  },
  {
    id: 'node-aether-routing',
    label: 'aether-core::routing',
    projectId: 'aether-core',
    engine: 'zensical',
    version: 'v1.2.0',
    layer: 'core',
    x: 645,
    y: 120,
    docId: 'aether-mesh-routing',
    status: 'synced',
    description: 'EWMA consistent-hash routing engine synchronized across regions.',
  },
  {
    id: 'node-aether-pipe',
    label: 'aether-core::pipelines',
    projectId: 'aether-core',
    engine: 'zensical',
    version: 'v1.2.0',
    layer: 'core',
    x: 645,
    y: 265,
    docId: 'aether-pipelines',
    status: 'pinned',
    description: 'Automated documentation build, search index compilation, and atomic rollback controller.',
  },
  {
    id: 'node-helios-ring',
    label: 'helios_runtime::RingBuffer',
    projectId: 'helios-runtime',
    engine: 'cargo',
    version: 'v1.4.0',
    layer: 'runtime',
    x: 925,
    y: 120,
    docId: 'helios-ringbuffer',
    status: 'synced',
    description: 'Lock-free cache-aligned ring buffer crate compiled with Cargo Docs.',
  },
  {
    id: 'node-helios-wal',
    label: 'helios_runtime::wal',
    projectId: 'helios-runtime',
    engine: 'cargo',
    version: 'v1.4.0',
    layer: 'runtime',
    x: 925,
    y: 265,
    docId: 'helios-wal-storage',
    status: 'drift',
    description: 'Write-ahead log SegmentWriter with io_uring group commits (v1.2.0 consumer drift flagged).',
  },
];

export const INITIAL_DEP_EDGES: DependencyEdge[] = [
  { from: 'node-pypulse', to: 'node-nexus', constraint: '^1.2.0', kind: 'protocol' },
  { from: 'node-pypulse', to: 'node-aether-routing', constraint: 'intersphinx >=1.2', kind: 'intersphinx' },
  { from: 'node-nexus', to: 'node-aether-routing', constraint: '^1.2.0', kind: 'runtime' },
  { from: 'node-nexus', to: 'node-aether-pipe', constraint: '^1.2.0', kind: 'protocol' },
  { from: 'node-aether-routing', to: 'node-helios-ring', constraint: '~1.4.0', kind: 'ffi' },
  { from: 'node-aether-pipe', to: 'node-helios-wal', constraint: '>=1.2.0, <2.0', kind: 'runtime' },
  { from: 'node-helios-ring', to: 'node-helios-wal', constraint: 'workspace', kind: 'runtime' },
];

export const INITIAL_GIT_COMMITS: GitCommit[] = [
  {
    sha: '9f4a21c84d10f92b3a6c55e1',
    shortSha: '9f4a21c',
    parentSha: '83a71d0',
    projectId: 'aether-core',
    branch: 'main',
    tag: 'v1.2.0',
    author: 'Elena Rostova',
    authorEmail: 'elena.rostova@docatlas.dev',
    date: '2026-11-28 16:42 UTC',
    message: 'docs(routing): document EWMA failover_budget and cross-link RingBuffer v1.4',
    docImpact: 'Release tag',
    relatedDocId: 'aether-mesh-routing',
    filesChanged: [
      {
        path: 'docs/architecture/mesh-routing.md',
        additions: 14,
        deletions: 5,
        diff: [
          { type: 'context', oldNum: 12, newNum: 12, content: 'routing:' },
          { type: 'remove', oldNum: 13, content: '  policy: static-weighted' },
          { type: 'remove', oldNum: 14, content: '  static_fallback:' },
          { type: 'remove', oldNum: 15, content: '    primary: us-east-1' },
          { type: 'add', newNum: 13, content: '  policy: ewma-consistent-hash' },
          { type: 'add', newNum: 14, content: '  sync_interval: 250ms' },
          { type: 'add', newNum: 15, content: '  failover_budget:' },
          { type: 'add', newNum: 16, content: '    max_error_ratio: 0.015' },
          { type: 'add', newNum: 17, content: '    drain_window: 15s' },
          { type: 'context', oldNum: 16, newNum: 18, content: '  ring_buffer:' },
        ],
      },
    ],
  },
  {
    sha: 'e71b90f19a3c48d22e91f0ab',
    shortSha: 'e71b90f',
    parentSha: 'a29d44e',
    projectId: 'helios-runtime',
    branch: 'main',
    tag: 'v1.4.0',
    author: 'Kenji Takahashi',
    authorEmail: 'kenji.t@docatlas.dev',
    date: '2026-11-21 11:18 UTC',
    message: 'rustdoc(queue): add const-generic RingBuffer<T, const N: usize> safety examples',
    docImpact: 'Updated docs',
    relatedDocId: 'helios-ringbuffer',
    filesChanged: [
      {
        path: 'crates/helios-runtime/src/queue/ring_buffer.rs',
        additions: 11,
        deletions: 3,
        diff: [
          { type: 'context', oldNum: 18, newNum: 18, content: '#[repr(align(64))]' },
          { type: 'remove', oldNum: 19, content: 'pub struct RingBuffer<T: Send> {' },
          { type: 'add', newNum: 19, content: '/// Cache-line aligned lock-free bounded buffer.' },
          { type: 'add', newNum: 20, content: 'pub struct RingBuffer<T, const N: usize>' },
          { type: 'add', newNum: 21, content: 'where T: Send + \'static {' },
          { type: 'context', oldNum: 20, newNum: 22, content: '    head: AtomicUsize,' },
        ],
      },
    ],
  },
  {
    sha: 'c40f12d77b61e04c9a21f4de',
    shortSha: 'c40f12d',
    parentSha: '8a1e67c',
    projectId: 'pypulse-sdk',
    branch: 'main',
    tag: 'v3.2.0',
    author: 'Priya Subramanian',
    authorEmail: 'priya.s@docatlas.dev',
    date: '2026-11-26 14:05 UTC',
    message: 'sphinx(intersphinx): bind TelemetryClient autodoc to Aether Core v1.2.0',
    docImpact: 'Cross-ref fix',
    relatedDocId: 'pypulse-telemetry-client',
    filesChanged: [
      {
        path: 'docs/source/conf.py',
        additions: 5,
        deletions: 2,
        diff: [
          { type: 'context', oldNum: 41, newNum: 41, content: 'intersphinx_mapping = {' },
          { type: 'remove', oldNum: 42, content: '    "aether": ("https://docs.internal/aether/v1.1.1", None),' },
          { type: 'add', newNum: 42, content: '    "aether": ("https://docs.internal/aether/v1.2.0", "aether-inv.txt"),' },
          { type: 'add', newNum: 43, content: '    "nexus": ("https://docs.internal/nexus/v1.2.0", None),' },
          { type: 'context', oldNum: 43, newNum: 44, content: '}' },
        ],
      },
    ],
  },
  {
    sha: 'd88e51b32f89a701c4b2e19a',
    shortSha: 'd88e51b',
    parentSha: '5a2c90e',
    projectId: 'nexus-gateway',
    branch: 'main',
    tag: 'v1.2.0',
    author: 'Sofia Alvarez',
    authorEmail: 'sofia.a@docatlas.dev',
    date: '2026-11-30 19:20 UTC',
    message: 'openapi(v1.2): publish Ed25519 JWT schema and /v1/routes/active response contract',
    docImpact: 'API schema',
    relatedDocId: 'nexus-edge-contract',
    filesChanged: [
      {
        path: 'spec/openapi-v1.2.yaml',
        additions: 18,
        deletions: 4,
        diff: [
          { type: 'context', oldNum: 1, newNum: 1, content: 'openapi: 3.1.0' },
          { type: 'remove', oldNum: 4, content: '  version: 1.1.1' },
          { type: 'add', newNum: 4, content: '  version: 1.2.0' },
          { type: 'add', newNum: 5, content: '  x-docatlas-search-index: true' },
          { type: 'context', oldNum: 5, newNum: 6, content: 'paths:' },
        ],
      },
    ],
  },
  {
    sha: '4c8e10b0912c7e65a11d88f0',
    shortSha: '4c8e10b',
    parentSha: '1b7d03a',
    projectId: 'aether-core',
    branch: 'release/v1.1',
    tag: 'v1.1.1',
    author: 'Marcus Vance',
    authorEmail: 'marcus.v@docatlas.dev',
    date: '2026-09-14 08:30 UTC',
    message: 'docs(release): finalize Aether Core v1.1.1 static fallback guide',
    docImpact: 'Release tag',
    relatedDocId: 'aether-mesh-routing',
    filesChanged: [
      {
        path: 'docs/architecture/mesh-routing.md',
        additions: 6,
        deletions: 1,
        diff: [
          { type: 'context', oldNum: 1, newNum: 1, content: '# Mesh Routing (v1.1.1)' },
          { type: 'add', newNum: 2, content: 'Static fallback priority lists ensure regional failover.' },
        ],
      },
    ],
  },
];

export const INITIAL_RELEASES: ReleaseEntry[] = [
  {
    id: 'rel-aether-120',
    projectId: 'aether-core',
    version: 'v1.2.0',
    previousVersion: 'v1.1.1',
    date: '2026-11-28',
    tagSha: '9f4a21c',
    status: 'latest',
    summary:
      'Introduces EWMA latency-aware consistent hashing, zero-copy RingBuffer bindings to Helios Runtime v1.4, and automated canary rollback probes.',
    highlights: [
      { type: 'Breaking', text: 'Replaced static_fallback YAML directive with failover_budget.max_error_ratio.', moduleRef: 'aether-core::routing', docId: 'aether-mesh-routing' },
      { type: 'Added', text: 'Canary health-check gate with 3-second atomic symlink rollback.', moduleRef: 'aether-core::pipelines', docId: 'aether-pipelines' },
      { type: 'Changed', text: 'Synchronized cross-reference inventory with Helios Runtime v1.4.0.', moduleRef: 'helios_runtime::RingBuffer', docId: 'helios-ringbuffer' },
    ],
    migrationNote:
      'Replace `routing.static_fallback` in `aether.yaml` with `routing.failover_budget: { max_error_ratio: 0.015, drain_window: 15s }` before upgrading control nodes.',
  },
  {
    id: 'rel-aether-111',
    projectId: 'aether-core',
    version: 'v1.1.1',
    previousVersion: 'v1.0.4',
    date: '2026-09-14',
    tagSha: '4c8e10b',
    status: 'supported',
    summary: 'Stabilized static weighted routing pools and added Zensical multi-tab manifest examples.',
    highlights: [
      { type: 'Added', text: 'Static regional fallback pools with configurable health check retry thresholds.', docId: 'aether-mesh-routing' },
      { type: 'Fixed', text: 'Resolved broken anchor slugs when exporting Zensical Markdown offline.', docId: 'aether-pipelines' },
    ],
  },
  {
    id: 'rel-helios-140',
    projectId: 'helios-runtime',
    version: 'v1.4.0',
    previousVersion: 'v1.2.0',
    date: '2026-11-21',
    tagSha: 'e71b90f',
    status: 'latest',
    summary: 'Const-generic RingBuffer<T, const N: usize>, io_uring WAL group commits, and full rustdoc JSON API extraction.',
    highlights: [
      { type: 'Added', text: 'ZeroCopyConsumer trait and simd-batch checksum acceleration.', moduleRef: 'helios_runtime::RingBuffer', docId: 'helios-ringbuffer' },
      { type: 'Added', text: 'SegmentWriter io_uring direct I/O batch appends.', moduleRef: 'helios_runtime::wal', docId: 'helios-wal-storage' },
    ],
  },
  {
    id: 'rel-pypulse-320',
    projectId: 'pypulse-sdk',
    version: 'v3.2.0',
    previousVersion: 'v3.1.4',
    date: '2026-11-26',
    tagSha: 'c40f12d',
    status: 'latest',
    summary: 'HTTP/2 multiplexed TelemetryClient with BatchConfig tuning and updated Sphinx intersphinx inventory.',
    highlights: [
      { type: 'Added', text: 'BatchConfig(flush_interval_ms, max_events) for bounded memory usage.', moduleRef: 'pypulse.client.TelemetryClient', docId: 'pypulse-telemetry-client' },
      { type: 'Deprecated', text: 'Legacy flush_sec positional argument scheduled for removal in v4.0.' },
    ],
  },
  {
    id: 'rel-nexus-120',
    projectId: 'nexus-gateway',
    version: 'v1.2.0',
    previousVersion: 'v1.1.1',
    date: '2026-11-30',
    tagSha: 'd88e51b',
    status: 'latest',
    summary: 'OpenAPI 3.1 contract upgrade, Ed25519 JWT signing, and active EWMA route inspection endpoint.',
    highlights: [
      { type: 'Added', text: 'GET /v1/routes/active returning live EWMA weights and draining zones.', docId: 'nexus-edge-contract' },
      { type: 'Deprecated', text: 'GET /v1/routes/static (v1.1.1 legacy endpoint).' },
    ],
  },
];

export const INITIAL_DEPLOYMENTS: DeploymentRecord[] = [
  {
    id: 'dep-908',
    projectId: 'aether-core',
    version: 'v1.2.1-rc1',
    commitSha: 'f12a88e',
    engine: 'zensical',
    environment: 'production',
    status: 'failed',
    triggeredBy: 'CI Auto-Deploy (PR #418)',
    startedAt: '2026-12-03 08:42 UTC',
    durationSec: 44,
    indexedDocs: 0,
    brokenRefs: 2,
    failureReason:
      'Cross-reference gate aborted publish: 2 broken intersphinx references to pypulse.client.LegacyEmitter. Production pointer remains safe on dep-901 (v1.2.0), or trigger instant rollback audit.',
    stages: [
      { name: 'Checkout & Version Matrix', status: 'passed', durationSec: 4, detail: 'Checked out v1.2.1-rc1' },
      { name: 'Engine Build (zensical)', status: 'passed', durationSec: 18, detail: 'Built 18 Markdown modules' },
      { name: 'Cross-Ref Verification', status: 'failed', durationSec: 12, detail: '2 unresolved symbol targets' },
      { name: 'Search Index Build', status: 'skipped', durationSec: 0, detail: 'Halted by policy gate' },
      { name: 'Atomic Publish & Health Check', status: 'skipped', durationSec: 0, detail: 'Traffic unaffected' },
    ],
  },
  {
    id: 'dep-901',
    projectId: 'aether-core',
    version: 'v1.2.0',
    commitSha: '9f4a21c',
    engine: 'zensical',
    environment: 'production',
    status: 'active',
    triggeredBy: 'Elena Rostova',
    startedAt: '2026-11-28 16:45 UTC',
    durationSec: 51,
    indexedDocs: 18,
    brokenRefs: 0,
    stages: [
      { name: 'Checkout & Version Matrix', status: 'passed', durationSec: 4, detail: 'Checked out v1.2.0' },
      { name: 'Engine Build (zensical)', status: 'passed', durationSec: 17, detail: 'Compiled 18 docs + 3 Mermaid SVGs' },
      { name: 'Cross-Ref Verification', status: 'passed', durationSec: 9, detail: '24/24 cross-repo links verified' },
      { name: 'Search Index Build', status: 'passed', durationSec: 12, detail: 'Indexed 1,420 unique tokens' },
      { name: 'Atomic Publish & Health Check', status: 'passed', durationSec: 9, detail: 'HTTP 200 across 4 edge regions' },
    ],
  },
  {
    id: 'dep-894',
    projectId: 'aether-core',
    version: 'v1.1.1',
    commitSha: '4c8e10b',
    engine: 'zensical',
    environment: 'production',
    status: 'healthy',
    triggeredBy: 'Marcus Vance',
    startedAt: '2026-09-14 08:35 UTC',
    durationSec: 46,
    indexedDocs: 15,
    brokenRefs: 0,
    stages: [
      { name: 'Checkout & Version Matrix', status: 'passed', durationSec: 4, detail: 'Checked out v1.1.1' },
      { name: 'Engine Build (zensical)', status: 'passed', durationSec: 16, detail: 'Compiled 15 docs' },
      { name: 'Cross-Ref Verification', status: 'passed', durationSec: 8, detail: '19/19 links verified' },
      { name: 'Search Index Build', status: 'passed', durationSec: 10, detail: 'Indexed 1,180 unique tokens' },
      { name: 'Atomic Publish & Health Check', status: 'passed', durationSec: 8, detail: 'Verified immutable snapshot' },
    ],
  },
  {
    id: 'dep-889',
    projectId: 'helios-runtime',
    version: 'v1.4.0',
    commitSha: 'e71b90f',
    engine: 'cargo',
    environment: 'production',
    status: 'active',
    triggeredBy: 'Kenji Takahashi',
    startedAt: '2026-11-21 11:25 UTC',
    durationSec: 68,
    indexedDocs: 24,
    brokenRefs: 0,
    stages: [
      { name: 'Checkout & Version Matrix', status: 'passed', durationSec: 5, detail: 'Checked out v1.4.0' },
      { name: 'Engine Build (cargo)', status: 'passed', durationSec: 34, detail: 'cargo doc --no-deps --all-features' },
      { name: 'Cross-Ref Verification', status: 'passed', durationSec: 11, detail: '31/31 intra-doc links verified' },
      { name: 'Search Index Build', status: 'passed', durationSec: 10, detail: 'Parsed rustdoc JSON symbols' },
      { name: 'Atomic Publish & Health Check', status: 'passed', durationSec: 8, detail: 'Verified across edge PoPs' },
    ],
  },
  {
    id: 'dep-882',
    projectId: 'pypulse-sdk',
    version: 'v3.2.0',
    commitSha: 'c40f12d',
    engine: 'sphinx',
    environment: 'production',
    status: 'active',
    triggeredBy: 'Priya Subramanian',
    startedAt: '2026-11-26 14:12 UTC',
    durationSec: 59,
    indexedDocs: 15,
    brokenRefs: 0,
    stages: [
      { name: 'Checkout & Version Matrix', status: 'passed', durationSec: 4, detail: 'Checked out v3.2.0' },
      { name: 'Engine Build (sphinx)', status: 'passed', durationSec: 27, detail: 'sphinx-build -b html -W' },
      { name: 'Cross-Ref Verification', status: 'passed', durationSec: 10, detail: 'Intersphinx inventory synced' },
      { name: 'Search Index Build', status: 'passed', durationSec: 10, detail: 'Indexed autodoc signatures' },
      { name: 'Atomic Publish & Health Check', status: 'passed', durationSec: 8, detail: 'HTTP 200 verified' },
    ],
  },
  {
    id: 'dep-875',
    projectId: 'nexus-gateway',
    version: 'v1.2.0',
    commitSha: 'd88e51b',
    engine: 'openapi',
    environment: 'production',
    status: 'active',
    triggeredBy: 'Sofia Alvarez',
    startedAt: '2026-11-30 19:24 UTC',
    durationSec: 38,
    indexedDocs: 12,
    brokenRefs: 0,
    stages: [
      { name: 'Checkout & Version Matrix', status: 'passed', durationSec: 3, detail: 'Checked out v1.2.0' },
      { name: 'Engine Build (openapi)', status: 'passed', durationSec: 12, detail: 'Validated OpenAPI 3.1 schema' },
      { name: 'Cross-Ref Verification', status: 'passed', durationSec: 7, detail: 'All endpoint refs valid' },
      { name: 'Search Index Build', status: 'passed', durationSec: 8, detail: 'Indexed endpoints & schemas' },
      { name: 'Atomic Publish & Health Check', status: 'passed', durationSec: 8, detail: 'HTTP 200 verified' },
    ],
  },
];

export const SAMPLE_AUTOGEN_SPECS: Record<'openapi-json' | 'sphinx-http' | 'rustdoc-routes', string> = {
  'openapi-json': `{
  "openapi": "3.1.0",
  "paths": {
    "/v1/index/rebuild": {
      "post": {
        "summary": "Trigger full-text search re-index",
        "description": "Recomputes TF-IDF postings across Sphinx, Zensical, and Cargo repositories.",
        "parameters": [
          { "name": "project", "in": "query", "required": false, "description": "Optional single project scope" }
        ]
      }
    },
    "/v1/versions/matrix": {
      "get": {
        "summary": "List tracked documentation module versions",
        "description": "Returns automated version matrix and API drift flags across integrated repos."
      }
    }
  }
}`,
  'sphinx-http': `.. http:get:: /v1/pypulse/schemas
   Return active Sphinx autodoc telemetry schemas.
   :query version: Target SDK version such as v3.2.0

.. http:post:: /v1/pypulse/validate
   Validate an incoming histogram payload against v3.2.0 rules.`,
  'rustdoc-routes': `#[route(GET, "/internal/wal/segments")]
/// List active Helios Runtime WAL segments and CRC32C status

#[route(POST, "/internal/ringbuffer/flush")]
/// Force-flush bounded zero-copy ring buffer slots to disk`,
};

export const INITIAL_VISUAL_CHANGELOGS: VisualChangelogEntry[] = [
  {
    id: 'vc-aether-120',
    releaseId: 'rel-aether-120',
    projectId: 'aether-core',
    version: 'v1.2.0',
    previousVersion: 'v1.1.1',
    summary:
      'Replaced static regional weight pools with EWMA latency-aware rings, lock-free Helios RingBuffer v1.4 handoffs, and automated canary symlink rollback.',
    architectureNodes: [
      {
        id: 'arch-pypulse',
        label: 'PyPulse SDK v3.2',
        subtitle: 'HDR Histogram Stream',
        role: 'component',
        change: 'changed',
        x: 110,
        y: 155,
        docId: 'pypulse-telemetry-client',
        beforeNote: 'v3.1.4 emitted synchronous HTTP/1.1 health pings every 1.0s.',
        afterNote: 'v3.2.0 streams multiplexed HTTP/2 HDR latency batches every 250ms.',
      },
      {
        id: 'arch-static',
        label: 'static_fallback Pool',
        subtitle: 'Removed Directive',
        role: 'gateway',
        change: 'breaking',
        x: 375,
        y: 72,
        docId: 'aether-mesh-routing',
        beforeNote: 'v1.1.1 routed traffic via static primary/secondary region priority lists.',
        afterNote: 'Removed in v1.2.0; replaced by failover_budget.max_error_ratio + drain_window.',
      },
      {
        id: 'arch-ewma',
        label: 'EWMA Hash Ring',
        subtitle: 'failover_budget (1.5%)',
        role: 'component',
        change: 'added',
        x: 375,
        y: 235,
        docId: 'aether-mesh-routing',
        beforeNote: 'Did not exist in v1.1.1; zone shifts required 3 consecutive probe failures.',
        afterNote: 'Computes 250ms decaying p99 weights and gracefully drains in-flight streams.',
      },
      {
        id: 'arch-ringbuf',
        label: 'Helios RingBuffer v1.4',
        subtitle: 'Const Generic <T, N>',
        role: 'runtime',
        change: 'changed',
        x: 660,
        y: 82,
        docId: 'helios-ringbuffer',
        beforeNote: 'v1.2 used runtime-sized heap queue via parking_lot/VecDeque.',
        afterNote: 'Zero-copy 64-byte cache-aligned lock-free slot swap with simd-batch checksums.',
      },
      {
        id: 'arch-canary',
        label: 'Canary Probe & Rollback',
        subtitle: '3s Atomic Symlink',
        role: 'component',
        change: 'added',
        x: 660,
        y: 235,
        docId: 'aether-pipelines',
        beforeNote: 'v1.1.1 promoted deployments immediately and required manual rollback.',
        afterNote: 'Runs 30s canary validation + cross-ref gate before swapping edge symlink.',
      },
    ],
    architectureEdges: [
      { id: 'ae-1', from: 'arch-pypulse', to: 'arch-ewma', label: '250ms p99 delta', change: 'added' },
      { id: 'ae-2', from: 'arch-pypulse', to: 'arch-static', label: 'Legacy probes (removed)', change: 'breaking', dashed: true },
      { id: 'ae-3', from: 'arch-ewma', to: 'arch-ringbuf', label: 'Zero-copy route epoch', change: 'changed' },
      { id: 'ae-4', from: 'arch-ewma', to: 'arch-canary', label: 'Epoch verification', change: 'added' },
    ],
    useCaseNodes: [
      {
        id: 'uc-actor-op',
        label: 'Platform Engineer',
        subtitle: 'Primary Actor',
        role: 'actor',
        change: 'unchanged',
        x: 96,
        y: 170,
        beforeNote: 'Authored static primary/secondary region overrides in aether.yaml.',
        afterNote: 'Declares error-budget thresholds and inspects live visual rollouts.',
      },
      {
        id: 'uc-actor-edge',
        label: 'Nexus Edge PoP',
        subtitle: 'System Actor',
        role: 'actor',
        change: 'changed',
        x: 744,
        y: 170,
        docId: 'nexus-edge-contract',
        beforeNote: 'Polled /v1/routes/static on health check failures.',
        afterNote: 'Receives signed EWMA route epochs and acknowledges canary drain.',
      },
      {
        id: 'uc-budget',
        label: 'Configure Failover Budget',
        subtitle: 'aether.yaml policy',
        role: 'usecase',
        change: 'breaking',
        x: 420,
        y: 54,
        docId: 'aether-mesh-routing',
        beforeNote: 'Used routing.static_fallback with manual failback restoration.',
        afterNote: 'Uses failover_budget.max_error_ratio (0.015) and 15s drain_window.',
      },
      {
        id: 'uc-drain',
        label: 'Adaptive Zone Drainage',
        subtitle: 'Zero-downtime shift',
        role: 'usecase',
        change: 'added',
        x: 420,
        y: 170,
        docId: 'aether-mesh-routing',
        beforeNote: 'Abrupt traffic cutover risked dropping active HTTP/2 streams.',
        afterNote: 'Gradually attenuates degraded zone weights while preserving existing streams.',
      },
      {
        id: 'uc-rollback',
        label: 'Trigger 3s Atomic Rollback',
        subtitle: 'Canary gate failure',
        role: 'usecase',
        change: 'added',
        x: 420,
        y: 286,
        docId: 'aether-pipelines',
        beforeNote: 'Required rebuilding prior docs and manually repointing CDN routes.',
        afterNote: 'Retains 25 immutable artifacts and swaps active edge pointer in 3 seconds.',
      },
    ],
    useCaseEdges: [
      { id: 'ue-1', from: 'uc-actor-op', to: 'uc-budget', label: 'Defines policy', change: 'breaking' },
      { id: 'ue-2', from: 'uc-actor-op', to: 'uc-rollback', label: 'Monitors gate', change: 'added' },
      { id: 'ue-3', from: 'uc-drain', to: 'uc-actor-edge', label: 'Drains HTTP/2 streams', change: 'added' },
      { id: 'ue-4', from: 'uc-budget', to: 'uc-drain', label: 'Triggers threshold', change: 'changed', dashed: true },
      { id: 'ue-5', from: 'uc-rollback', to: 'uc-actor-edge', label: 'Restores symlink', change: 'added' },
    ],
  },
  {
    id: 'vc-helios-140',
    releaseId: 'rel-helios-140',
    projectId: 'helios-runtime',
    version: 'v1.4.0',
    previousVersion: 'v1.2.0',
    summary:
      'Upgraded RingBuffer from runtime-sized allocations to const-generic power-of-two bitmasking and introduced io_uring WAL group commits.',
    architectureNodes: [
      {
        id: 'h-ring-120',
        label: 'with_capacity(usize)',
        subtitle: 'Heap Runtime Sizing',
        role: 'component',
        change: 'deprecated',
        x: 130,
        y: 85,
        docId: 'helios-ringbuffer',
        beforeNote: 'v1.2.0 computed modulo slot offsets dynamically on heap-allocated storage.',
        afterNote: 'Superseded by compile-time const generic RingBuffer<T, const N: usize>.',
      },
      {
        id: 'h-ring-140',
        label: 'RingBuffer<T, const N>',
        subtitle: '64B Cache-Line Aligned',
        role: 'runtime',
        change: 'changed',
        x: 130,
        y: 235,
        docId: 'helios-ringbuffer',
        beforeNote: 'Required integer division for ring wraparound.',
        afterNote: 'Uses single bitwise AND mask + Acquire/Release pairing + ZeroCopyConsumer.',
      },
      {
        id: 'h-simd',
        label: 'simd-batch Drain',
        subtitle: 'Zero-Copy Slice',
        role: 'component',
        change: 'added',
        x: 410,
        y: 160,
        docId: 'helios-ringbuffer',
        beforeNote: 'Checksums ran per frame outside the ring iterator.',
        afterNote: 'Computes vectorized CRC32C inside drain_batch without heap copies.',
      },
      {
        id: 'h-wal',
        label: 'SegmentWriter (io_uring)',
        subtitle: 'Group Commit LSN',
        role: 'runtime',
        change: 'added',
        x: 680,
        y: 160,
        docId: 'helios-wal-storage',
        beforeNote: 'v1.2.0 invoked synchronous POSIX pwritev + fdatasync per batch.',
        afterNote: 'Coalesces concurrent batches into single io_uring SQE group commits.',
      },
    ],
    architectureEdges: [
      { id: 'he-1', from: 'h-ring-120', to: 'h-simd', label: 'Replaced path', change: 'deprecated', dashed: true },
      { id: 'he-2', from: 'h-ring-140', to: 'h-simd', label: 'drain_batch(&self)', change: 'added' },
      { id: 'he-3', from: 'h-simd', to: 'h-wal', label: '4KB direct I/O frames', change: 'added' },
    ],
    useCaseNodes: [
      {
        id: 'h-uc-prod',
        label: 'Rust Worker Crate',
        subtitle: 'Producer Actor',
        role: 'actor',
        change: 'unchanged',
        x: 110,
        y: 160,
        docId: 'helios-ringbuffer',
        beforeNote: 'Enqueued frames via runtime-sized RingBuffer.',
        afterNote: 'Calls try_push in O(1) wait-free time with compile-time power-of-two checks.',
      },
      {
        id: 'h-uc-zero',
        label: 'Consume Zero-Copy Slices',
        subtitle: 'ZeroCopyConsumer trait',
        role: 'usecase',
        change: 'added',
        x: 400,
        y: 95,
        docId: 'helios-ringbuffer',
        beforeNote: 'Required cloning Vec<WalFrame> across worker boundaries.',
        afterNote: 'Borrows contiguous committed slices directly from ring slot memory.',
      },
      {
        id: 'h-uc-flush',
        label: 'Coalesced Group Fsync',
        subtitle: 'io_uring append_batch',
        role: 'usecase',
        change: 'changed',
        x: 400,
        y: 230,
        docId: 'helios-wal-storage',
        beforeNote: 'Serialized concurrent writers behind fdatasync barriers.',
        afterNote: 'Returns monotonic commit LSN after batched NVMe submission.',
      },
      {
        id: 'h-uc-disk',
        label: 'NVMe WAL Segment',
        subtitle: 'Storage Sink',
        role: 'actor',
        change: 'unchanged',
        x: 690,
        y: 160,
        docId: 'helios-wal-storage',
        beforeNote: 'Received single-writer pwritev segments.',
        afterNote: 'Persists hardware CRC32C checksummed 4KB-aligned direct I/O blocks.',
      },
    ],
    useCaseEdges: [
      { id: 'hue-1', from: 'h-uc-prod', to: 'h-uc-zero', label: 'Acquire/Release handoff', change: 'added' },
      { id: 'hue-2', from: 'h-uc-zero', to: 'h-uc-flush', label: 'Batches frames', change: 'changed' },
      { id: 'hue-3', from: 'h-uc-flush', to: 'h-uc-disk', label: 'io_uring SQE', change: 'added' },
    ],
  },
  {
    id: 'vc-pypulse-320',
    releaseId: 'rel-pypulse-320',
    projectId: 'pypulse-sdk',
    version: 'v3.2.0',
    previousVersion: 'v3.1.4',
    summary:
      'Migrated TelemetryClient from synchronous HTTP/1.1 keep-alive flushing to multiplexed HTTP/2 streams with BatchConfig backpressure.',
    architectureNodes: [
      {
        id: 'p-app',
        label: 'Python Async Service',
        subtitle: 'emit_histogram()',
        role: 'component',
        change: 'changed',
        x: 115,
        y: 160,
        docId: 'pypulse-telemetry-client',
        beforeNote: 'v3.1.4 blocked on flush_sec intervals using HTTP/1.1 keep-alive.',
        afterNote: 'Buffers locally in HDR histogram without awaiting network I/O.',
      },
      {
        id: 'p-batch',
        label: 'BatchConfig Scheduler',
        subtitle: '250ms / 512 events',
        role: 'component',
        change: 'added',
        x: 400,
        y: 90,
        docId: 'pypulse-telemetry-client',
        beforeNote: 'Relied on deprecated flush_sec float argument.',
        afterNote: 'Bounds memory usage and applies decorrelated jitter backoff on HTTP 429.',
      },
      {
        id: 'p-sphinx',
        label: 'Intersphinx Inventory',
        subtitle: 'Aether + Nexus Refs',
        role: 'gateway',
        change: 'changed',
        x: 400,
        y: 235,
        docId: 'pypulse-telemetry-client',
        beforeNote: 'Linked only to Aether Core v1.1.1 objects.inv.',
        afterNote: 'Pins cross-refs to Aether v1.2.0 and Nexus Gateway OpenAPI v1.2.0.',
      },
      {
        id: 'p-gw',
        label: 'Nexus HTTP/2 Ingest',
        subtitle: 'Ed25519 JWT Stream',
        role: 'runtime',
        change: 'changed',
        x: 685,
        y: 160,
        docId: 'nexus-edge-contract',
        beforeNote: 'Accepted single HTTP/1.1 JSON posts.',
        afterNote: 'Multiplexes concurrent gRPC/HTTP2 streams with X-Idempotency-Key.',
      },
    ],
    architectureEdges: [
      { id: 'pe-1', from: 'p-app', to: 'p-batch', label: 'Non-blocking buffer', change: 'added' },
      { id: 'pe-2', from: 'p-batch', to: 'p-gw', label: 'HTTP/2 multiplexed', change: 'changed' },
      { id: 'pe-3', from: 'p-sphinx', to: 'p-gw', label: ':http:post: ref', change: 'changed', dashed: true },
    ],
    useCaseNodes: [
      {
        id: 'p-uc-dev',
        label: 'Python Developer',
        subtitle: 'SDK Consumer',
        role: 'actor',
        change: 'unchanged',
        x: 110,
        y: 160,
        docId: 'pypulse-telemetry-client',
        beforeNote: 'Passed flush_sec=1.0 to TelemetryClient.',
        afterNote: 'Uses async context manager with BatchConfig(flush_interval_ms=250).',
      },
      {
        id: 'p-uc-emit',
        label: 'Record Bounded Histograms',
        subtitle: 'Adaptive Backpressure',
        role: 'usecase',
        change: 'added',
        x: 400,
        y: 100,
        docId: 'pypulse-telemetry-client',
        beforeNote: 'Unbounded queue risked memory growth during gateway throttling.',
        afterNote: 'Drops oldest samples beyond max_events and backs off with jitter.',
      },
      {
        id: 'p-uc-flush',
        label: 'Multiplexed Async Flush',
        subtitle: 'flush_async() over HTTP/2',
        role: 'usecase',
        change: 'changed',
        x: 400,
        y: 225,
        docId: 'pypulse-telemetry-client',
        beforeNote: 'Opened separate HTTP/1.1 requests per batch.',
        afterNote: 'Shares multiplexed HTTP/2 pool with scoped telemetry:write bearer tokens.',
      },
      {
        id: 'p-uc-nexus',
        label: 'Nexus Telemetry API',
        subtitle: '/v1/telemetry/ingest',
        role: 'actor',
        change: 'changed',
        x: 690,
        y: 160,
        docId: 'nexus-edge-contract',
        beforeNote: 'Verified HS256 bearer credentials.',
        afterNote: 'Validates Ed25519 JWT + deduplicates 5-minute idempotency keys.',
      },
    ],
    useCaseEdges: [
      { id: 'pue-1', from: 'p-uc-dev', to: 'p-uc-emit', label: 'Configures BatchConfig', change: 'added' },
      { id: 'pue-2', from: 'p-uc-dev', to: 'p-uc-flush', label: 'async with client', change: 'changed' },
      { id: 'pue-3', from: 'p-uc-flush', to: 'p-uc-nexus', label: 'HTTP/2 stream', change: 'changed' },
    ],
  },
  {
    id: 'vc-nexus-120',
    releaseId: 'rel-nexus-120',
    projectId: 'nexus-gateway',
    version: 'v1.2.0',
    previousVersion: 'v1.1.1',
    summary:
      'Upgraded edge contract to OpenAPI 3.1 with Ed25519 JWKS key rotation, idempotent telemetry ingestion, and live EWMA route introspection.',
    architectureNodes: [
      {
        id: 'n-hs256',
        label: 'HS256 Auth Filter',
        subtitle: 'Shared Secret (v1.1.1)',
        role: 'gateway',
        change: 'deprecated',
        x: 130,
        y: 85,
        docId: 'nexus-edge-contract',
        beforeNote: 'Verified HMAC-SHA256 bearer tokens with static shared keys.',
        afterNote: 'Deprecated in favor of asymmetric Ed25519 JWT signing + JWKS polling.',
      },
      {
        id: 'n-ed25519',
        label: 'Ed25519 JWKS Verifier',
        subtitle: '3-Key Concurrent Cache',
        role: 'gateway',
        change: 'added',
        x: 130,
        y: 235,
        docId: 'nexus-edge-contract',
        beforeNote: 'Key rotation required coordinated gateway restarts.',
        afterNote: 'Polls JWKS every 60s caching 3 active keys for zero-downtime rotation.',
      },
      {
        id: 'n-idem',
        label: 'Idempotency Deduper',
        subtitle: '5-Min Sliding Window',
        role: 'component',
        change: 'added',
        x: 415,
        y: 160,
        docId: 'nexus-edge-contract',
        beforeNote: 'Retried telemetry batches could skew latency aggregates.',
        afterNote: 'Deduplicates X-Idempotency-Key headers before forwarding to Aether Core.',
      },
      {
        id: 'n-routes',
        label: 'GET /v1/routes/active',
        subtitle: 'OpenAPI 3.1 Introspection',
        role: 'component',
        change: 'added',
        x: 685,
        y: 160,
        docId: 'nexus-edge-contract',
        beforeNote: 'Exposed only /v1/routes/static (now deprecated).',
        afterNote: 'Returns live EWMA weights, p99 latencies, and draining zone states.',
      },
    ],
    architectureEdges: [
      { id: 'ne-1', from: 'n-hs256', to: 'n-idem', label: 'Legacy path', change: 'deprecated', dashed: true },
      { id: 'ne-2', from: 'n-ed25519', to: 'n-idem', label: 'Verified telemetry:write', change: 'added' },
      { id: 'ne-3', from: 'n-idem', to: 'n-routes', label: 'Feeds EWMA ring', change: 'changed' },
    ],
    useCaseNodes: [
      {
        id: 'n-uc-client',
        label: 'Edge API Consumer',
        subtitle: 'Client Actor',
        role: 'actor',
        change: 'unchanged',
        x: 110,
        y: 160,
        docId: 'nexus-edge-contract',
        beforeNote: 'Authenticated via HS256 JWT and queried /v1/routes/static.',
        afterNote: 'Uses Ed25519 bearer tokens and X-Idempotency-Key headers.',
      },
      {
        id: 'n-uc-rotate',
        label: 'Zero-Downtime Key Rotation',
        subtitle: '60s JWKS Cache',
        role: 'usecase',
        change: 'added',
        x: 405,
        y: 95,
        docId: 'nexus-edge-contract',
        beforeNote: 'Rotating signing secrets dropped active client streams.',
        afterNote: 'Caches up to 3 active Ed25519 key IDs concurrently across edge PoPs.',
      },
      {
        id: 'n-uc-inspect',
        label: 'Inspect Live EWMA Routes',
        subtitle: 'GET /v1/routes/active',
        role: 'usecase',
        change: 'added',
        x: 405,
        y: 230,
        docId: 'nexus-edge-contract',
        beforeNote: 'Only static region weights were inspectable.',
        afterNote: 'Surfaces real-time zone weights, draining status, and route revision.',
      },
      {
        id: 'n-uc-core',
        label: 'Aether Control Plane',
        subtitle: 'SPIFFE mTLS Upstream',
        role: 'actor',
        change: 'unchanged',
        x: 690,
        y: 160,
        docId: 'aether-mesh-routing',
        beforeNote: 'Consumed un-deduplicated telemetry samples.',
        afterNote: 'Receives clean idempotent batches over SPIFFE mutual TLS.',
      },
    ],
    useCaseEdges: [
      { id: 'nue-1', from: 'n-uc-client', to: 'n-uc-rotate', label: 'Presents Ed25519 JWT', change: 'added' },
      { id: 'nue-2', from: 'n-uc-client', to: 'n-uc-inspect', label: 'Queries route revision', change: 'added' },
      { id: 'nue-3', from: 'n-uc-inspect', to: 'n-uc-core', label: 'mTLS SPIFFE sync', change: 'changed' },
    ],
  },
];

