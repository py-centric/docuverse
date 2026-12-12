export type StackCategory = 'language' | 'framework' | 'protocol' | 'docs-engine';

export type StackFilterCategory = 'all' | StackCategory;

export type StackUseCaseId =
  | 'control-plane'
  | 'edge-portal'
  | 'zero-copy-engine'
  | 'telemetry-sdk';

export interface StackNode {
  id: string;
  name: string;
  shortLabel: string;
  category: StackCategory;
  version: string;
  ecosystem: string;
  role: string;
  summary: string;
  whenToUse: string;
  bestPractices: string[];
  crossRefSyntax: string;
  starterTitle: string;
  starterLanguage: string;
  starterCode: string;
  linkedProjectId: string;
  linkedDocId: string;
  x: number;
  y: number;
}

export interface StackEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  kind: 'runtime' | 'contract' | 'toolchain';
}

export interface StackUseCase {
  id: StackUseCaseId;
  title: string;
  subtitle: string;
  rationale: string;
  nodeIds: string[];
  primaryProjectId: string;
  primaryDocId: string;
}

export interface ConnectedStackContext {
  node: StackNode | null;
  upstreamNodes: StackNode[];
  downstreamNodes: StackNode[];
  connectedNodeIds: Set<string>;
  connectedEdgeIds: Set<string>;
}

export interface RecommendedStackPath {
  useCase: StackUseCase;
  orderedNodes: StackNode[];
  nodeIds: Set<string>;
  edgeIds: Set<string>;
}

export const STACK_COLUMN_META: {
  category: StackCategory;
  label: string;
  x: number;
}[] = [
  { category: 'language', label: 'Languages', x: 108 },
  { category: 'framework', label: 'Frameworks & Runtimes', x: 388 },
  { category: 'protocol', label: 'Protocols & Contracts', x: 672 },
  { category: 'docs-engine', label: 'Doc Toolchains', x: 952 },
];

export const STACK_NODES: StackNode[] = [
  // Column 1: Languages
  {
    id: 'lang-go',
    name: 'Go 1.23',
    shortLabel: 'Go 1.23',
    category: 'language',
    version: '1.23.4',
    ecosystem: 'Aether Core',
    role: 'Distributed Control Plane Language',
    summary:
      'Statically typed, compiled systems language powering Aether Core routing control planes, mesh schedulers, and deterministic failover controllers.',
    whenToUse:
      'Choose Go for high-concurrency network services, control-plane daemons, and CLI tooling where fast compilation and predictable goroutine scheduling matter.',
    bestPractices: [
      'Propagate context.Context across every RPC boundary and enforce explicit deadline budgets.',
      'Isolate hot-path ring allocations with sync.Pool to keep tail GC pauses under 1 ms.',
      'Annotate exported configuration structs so Zensical doc generators stay aligned with schema tags.',
    ],
    crossRefSyntax: '[[zensical:aether-core/mesh-routing]]',
    starterTitle: 'EWMA Policy Router (Go)',
    starterLanguage: 'go',
    starterCode: `package router

import "context"

func SelectEndpoint(ctx context.Context, ring *ConsistentHashRing, key string) (Endpoint, error) {
\tselect {
\tcase <-ctx.Done():
\t\treturn Endpoint{}, ctx.Err()
\tdefault:
\t\treturn ring.PickLowestEWMA(key), nil
\t}
}`,
    linkedProjectId: 'aether-core',
    linkedDocId: 'aether-mesh-routing',
    x: 108,
    y: 92,
  },
  {
    id: 'lang-ts',
    name: 'TypeScript 5.7',
    shortLabel: 'TypeScript 5.7',
    category: 'language',
    version: '5.7.2',
    ecosystem: 'DocAtlas & Edge Clients',
    role: 'Strict Typed Web & SDK Language',
    summary:
      'Structurally typed JavaScript superset powering the DocAtlas portal UI, interactive API sandboxes, and typed edge client libraries.',
    whenToUse:
      'Choose TypeScript for developer portals, typed browser/Node SDKs, and schema-driven API consumers generated directly from OpenAPI 3.1 contracts.',
    bestPractices: [
      'Enable strict mode and discriminated unions for all API response envelopes and workspace states.',
      'Keep pure domain logic decoupled in framework-free utility modules for fast unit testing.',
      'Generate request and response interfaces from OpenAPI schemas instead of duplicating types by hand.',
    ],
    crossRefSyntax: '[[openapi:nexus-gateway/routing]]',
    starterTitle: 'Typed Edge Client Envelope (TypeScript)',
    starterLanguage: 'ts',
    starterCode: `export type IngestResult =
  | { ok: true; batchId: string; accepted: number }
  | { ok: false; code: 'QUOTA_EXCEEDED' | 'INVALID_SIG'; retryAfterMs: number };

export async function postBatch(payload: Uint8Array, idempotencyKey: string): Promise<IngestResult> {
  const res = await fetch('/v1/ingest', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: payload,
  });
  return res.json() as Promise<IngestResult>;
}`,
    linkedProjectId: 'aether-core',
    linkedDocId: 'aether-pipelines',
    x: 108,
    y: 184,
  },
  {
    id: 'lang-rust',
    name: 'Rust 1.84',
    shortLabel: 'Rust 1.84',
    category: 'language',
    version: '1.84.0',
    ecosystem: 'Helios Runtime',
    role: 'Zero-Copy Execution & Storage Language',
    summary:
      'Memory-safe systems language without a garbage collector, powering Helios Runtime lock-free ring buffers and write-ahead log (WAL) segments.',
    whenToUse:
      'Choose Rust for ultra-low-latency packet engines, deterministic storage layers, and memory-bounded FFI libraries where tail latency jitter is unacceptable.',
    bestPractices: [
      'Document every unsafe block with a # Safety invariant section verified by cargo test --doc.',
      'Prefer const-generic power-of-two capacities for ring buffers to replace modulo with bitwise masks.',
      'Pair Acquire/Release atomic orderings explicitly and audit contention under Loom tests.',
    ],
    crossRefSyntax: '[[cargo:helios_runtime::RingBuffer]]',
    starterTitle: 'Lock-Free Ring Buffer Push (Rust)',
    starterLanguage: 'rust',
    starterCode: `use helios_runtime::RingBuffer;

pub fn enqueue_frame<const N: usize>(ring: &RingBuffer<u64, N>, frame_id: u64) -> Result<(), u64> {
    // Power-of-two capacity guarantees single-cycle bitmask indexing
    ring.try_push(frame_id)
}`,
    linkedProjectId: 'helios-runtime',
    linkedDocId: 'helios-ringbuffer',
    x: 108,
    y: 276,
  },
  {
    id: 'lang-python',
    name: 'Python 3.12',
    shortLabel: 'Python 3.12',
    category: 'language',
    version: '3.12.7',
    ecosystem: 'PyPulse SDK',
    role: 'Async Data & Telemetry SDK Language',
    summary:
      'Expressive, typed Python runtime powering PyPulse SDK for streaming telemetry pipelines, ML feature emitters, and automated observability jobs.',
    whenToUse:
      'Choose Python 3.12 for scientific pipelines, telemetry ingestion scripts, and rapid SDK ergonomics backed by native Rust or C extensions.',
    bestPractices: [
      'Use PEP 695 type parameters and strict mypy/pyright checks across public SDK classes.',
      'Always manage TelemetryClient instances inside async with context managers to flush buffers cleanly.',
      'Include Sphinx-compatible Google/NumPy docstrings so autodoc and intersphinx references resolve automatically.',
    ],
    crossRefSyntax: '[[sphinx:pypulse.client.TelemetryClient]]',
    starterTitle: 'Async Telemetry Context (Python)',
    starterLanguage: 'python',
    starterCode: `from pypulse.client import TelemetryClient

async def emit_latency_sample(region: str, p99_ms: float) -> None:
    async with TelemetryClient(endpoint="https://edge.nexus.internal") as client:
        await client.emit_histogram("mesh.route.p99", p99_ms, tags={"region": region})`,
    linkedProjectId: 'pypulse-sdk',
    linkedDocId: 'pypulse-telemetry-client',
    x: 108,
    y: 368,
  },

  // Column 2: Frameworks & Runtimes
  {
    id: 'fw-grpc-go',
    name: 'gRPC-Go + xDS',
    shortLabel: 'gRPC-Go + xDS',
    category: 'framework',
    version: 'v1.68',
    ecosystem: 'Aether Core',
    role: 'Mesh Control Plane RPC Stack',
    summary:
      'Bidirectional streaming RPC runtime implementing Envoy xDS discovery snapshots for sub-second canary drainage and cluster weight updates.',
    whenToUse:
      'Use for internal service-to-service mesh coordination, streaming topology updates, and strongly typed binary RPC contracts.',
    bestPractices: [
      'Enable keepalive pings and bounded receive windows to detect half-open cross-region streams early.',
      'Version xDS snapshot nonces monotonically so edge gateways can safely rollback malformed policies.',
      'Emit structured OpenTelemetry spans on every stream reconnect and policy acknowledgment.',
    ],
    crossRefSyntax: '[[zensical:aether-core/mesh-routing]]',
    starterTitle: 'xDS Snapshot Stream Handler',
    starterLanguage: 'go',
    starterCode: `func (s *ControlServer) StreamRoutes(stream pb.Mesh_StreamRoutesServer) error {
\tfor snap := range s.broadcaster.Subscribe(stream.Context()) {
\t\tif err := stream.Send(snap.ToProto()); err != nil {
\t\t\treturn err
\t\t}
\t}
\treturn nil
}`,
    linkedProjectId: 'aether-core',
    linkedDocId: 'aether-mesh-routing',
    x: 388,
    y: 92,
  },
  {
    id: 'fw-react-vite',
    name: 'React 19 + Vite',
    shortLabel: 'React 19 + Vite',
    category: 'framework',
    version: '19.0 / 6.1',
    ecosystem: 'DocAtlas & Edge Portal',
    role: 'Component UI & Build Toolchain',
    summary:
      'Modular component runtime paired with fast ES-module bundling for interactive documentation, live API sandboxes, and visual diagrams.',
    whenToUse:
      'Use for rich multi-view engineering portals, live interactive explorers, and client-side search interfaces requiring instant transitions.',
    bestPractices: [
      'Keep expensive indexing and graph analytics memoized or isolated in pure TypeScript helpers.',
      'Build keyboard-accessible controls with semantic HTML buttons, landmarks, and visible focus rings.',
      'Ensure every glass or surface component ships paired light and dark mode contrast tokens.',
    ],
    crossRefSyntax: '[[openapi:nexus-gateway/routing]]',
    starterTitle: 'Memoized Search Hook Pattern',
    starterLanguage: 'tsx',
    starterCode: `const results = useMemo(
  () => searchDocuments(index, query, { projectId, docType, dateRange }),
  [index, query, projectId, docType, dateRange]
);`,
    linkedProjectId: 'nexus-gateway',
    linkedDocId: 'nexus-edge-contract',
    x: 388,
    y: 184,
  },
  {
    id: 'fw-tokio',
    name: 'Tokio + io_uring',
    shortLabel: 'Tokio + io_uring',
    category: 'framework',
    version: '1.42',
    ecosystem: 'Helios Runtime',
    role: 'Async Systems & Kernel I/O Runtime',
    summary:
      'Work-stealing Rust async executor combined with Linux io_uring submission queues for group-committed WAL flushes and zero-copy sockets.',
    whenToUse:
      'Use when building high-throughput storage engines or network proxies that require tens of thousands of concurrent connections per core.',
    bestPractices: [
      'Never block Tokio worker threads with synchronous filesystem or CPU-heavy compression loops.',
      'Batch WAL fsync calls via group-commit windows to amortize NVMe write latency.',
      'Pin io_uring buffers cleanly across submission and completion lifecycles.',
    ],
    crossRefSyntax: '[[cargo:helios_runtime::wal::SegmentWriter]]',
    starterTitle: 'Group-Commit WAL Flush (Tokio)',
    starterLanguage: 'rust',
    starterCode: `pub async fn flush_segment(writer: &mut SegmentWriter) -> std::io::Result<u64> {
    let bytes = writer.drain_pending_batch().await?;
    writer.sync_data().await?;
    Ok(bytes)
}`,
    linkedProjectId: 'helios-runtime',
    linkedDocId: 'helios-wal-storage',
    x: 388,
    y: 276,
  },
  {
    id: 'fw-asyncio',
    name: 'AsyncIO + Pydantic',
    shortLabel: 'AsyncIO + Pydantic',
    category: 'framework',
    version: 'v2.10',
    ecosystem: 'PyPulse SDK',
    role: 'Async Ingestion & Validation Framework',
    summary:
      'Python coroutine runtime paired with Rust-backed Pydantic v2 schema validation for adaptive backpressure and zero-drop metric batching.',
    whenToUse:
      'Use for Python ingestion workers and client SDKs needing strict runtime payload validation with minimal serialization overhead.',
    bestPractices: [
      'Bound internal asyncio.Queue sizes and expose backpressure watermarks to callers.',
      'Compile Pydantic TypeAdapter instances once at module load rather than inside hot loops.',
      'Apply exponential backoff with full jitter on transient HTTP 429 or 503 edge responses.',
    ],
    crossRefSyntax: '[[sphinx:pypulse.client.TelemetryClient]]',
    starterTitle: 'Validated Metric Model (Pydantic v2)',
    starterLanguage: 'python',
    starterCode: `from pydantic import BaseModel, Field

class MetricSample(BaseModel):
    name: str = Field(min_length=3, max_length=128)
    value: float
    region: str = "us-west-2"`,
    linkedProjectId: 'pypulse-sdk',
    linkedDocId: 'pypulse-telemetry-client',
    x: 388,
    y: 368,
  },

  // Column 3: Protocols & Contracts
  {
    id: 'proto-protobuf',
    name: 'Protobuf v3 / HTTP/2',
    shortLabel: 'Protobuf / HTTP/2',
    category: 'protocol',
    version: 'proto3',
    ecosystem: 'Aether & Helios',
    role: 'Binary Control-Plane Wire Contract',
    summary:
      'Backward-compatible binary schema format carrying multiplexed HTTP/2 streams between Aether Core control planes and Helios Runtime nodes.',
    whenToUse:
      'Use for low-overhead internal RPCs, strict field numbering evolution, and multi-language code generation across Go, Rust, and Python.',
    bestPractices: [
      'Never reuse removed field numbers; mark retired slots with reserved declarations.',
      'Run buf breaking checks in CI before merging changes to shared proto packages.',
      'Link proto message identifiers directly from Zensical architecture pages for traceability.',
    ],
    crossRefSyntax: '[[zensical:aether-core/mesh-routing]]',
    starterTitle: 'Mesh Route Policy Schema (Proto3)',
    starterLanguage: 'protobuf',
    starterCode: `syntax = "proto3";
package aether.mesh.v1;

message RouteWeight {
  string cluster_id = 1;
  uint32 weight_bps = 2;
  uint32 ewma_latency_us = 3;
}`,
    linkedProjectId: 'aether-core',
    linkedDocId: 'aether-mesh-routing',
    x: 672,
    y: 120,
  },
  {
    id: 'proto-openapi',
    name: 'OpenAPI 3.1 Schema',
    shortLabel: 'OpenAPI 3.1',
    category: 'protocol',
    version: '3.1.0',
    ecosystem: 'Nexus Gateway',
    role: 'Public Edge REST Contract',
    summary:
      'JSON Schema-aligned HTTP contract defining Nexus Gateway authentication, Ed25519 signature headers, rate quotas, and idempotency semantics.',
    whenToUse:
      'Use for public or partner-facing REST endpoints where self-documenting schemas, interactive request sandboxes, and SDK generation are critical.',
    bestPractices: [
      'Include realistic example payloads and error status schemas (400, 401, 429) for every route.',
      'Require Idempotency-Key headers on all mutating POST ingestion endpoints.',
      'Validate CI diffs against previous released OpenAPI specs to catch accidental breaking changes.',
    ],
    crossRefSyntax: '[[openapi:nexus-gateway/routing]]',
    starterTitle: 'OpenAPI 3.1 Route Contract (YAML)',
    starterLanguage: 'yaml',
    starterCode: `paths:
  /v1/ingest:
    post:
      summary: Submit signed telemetry batch
      parameters:
        - name: Idempotency-Key
          in: header
          required: true
          schema: { type: string, format: uuid }`,
    linkedProjectId: 'nexus-gateway',
    linkedDocId: 'nexus-edge-contract',
    x: 672,
    y: 230,
  },
  {
    id: 'proto-ffi',
    name: 'Lock-Free FFI Ring',
    shortLabel: 'Lock-Free FFI',
    category: 'protocol',
    version: 'ABI v1.4',
    ecosystem: 'Helios ↔ PyPulse',
    role: 'Zero-Copy Cross-Language ABI Bridge',
    summary:
      'Cache-line-aligned C-ABI / PyO3 shared memory ring enabling Python and Go callers to hand packet frames to Rust without serialization copies.',
    whenToUse:
      'Use when high-level orchestrators need sub-microsecond handoff into Rust execution engines without crossing a network socket.',
    bestPractices: [
      'Pad head and tail cursors to 64-byte cache lines (#[repr(align(64))]) to eliminate false sharing.',
      'Expose explicit versioned ABI handshake functions before exchanging raw pointers.',
      'Always map Rust panics to error codes at the FFI boundary--never unwind across C-ABI.',
    ],
    crossRefSyntax: '[[cargo:helios_runtime::RingBuffer]]',
    starterTitle: 'Cache-Aligned FFI Header (Rust)',
    starterLanguage: 'rust',
    starterCode: `#[repr(C, align(64))]
pub struct RingCursor {
    pub head: std::sync::atomic::AtomicUsize,
    pub tail: std::sync::atomic::AtomicUsize,
}`,
    linkedProjectId: 'helios-runtime',
    linkedDocId: 'helios-ringbuffer',
    x: 672,
    y: 340,
  },

  // Column 4: Doc Toolchains
  {
    id: 'doc-zensical',
    name: 'Zensical Markdown',
    shortLabel: 'Zensical MD',
    category: 'docs-engine',
    version: 'v2.4',
    ecosystem: 'Aether Core',
    role: 'Narrative Guides & Architecture Engine',
    summary:
      'Markdown-first documentation engine supporting admonitions, versioned snapshots, tabbed code samples, Mermaid diagrams, and cross-engine refs.',
    whenToUse:
      'Use for architecture guides, operational runbooks, migration tutorials, and multi-repository conceptual narratives.',
    bestPractices: [
      'Structure pages with clear H2/H3 sections so the auto-generated TOC and reading time stay scannable.',
      'Embed verified cross-engine references ([[cargo:...]], [[sphinx:...]]) rather than hardcoded URLs.',
      'Pair breaking-change admonitions with side-by-side versioned config tabs.',
    ],
    crossRefSyntax: '[[zensical:aether-core/pipelines]]',
    starterTitle: 'Zensical Frontmatter & Cross-Ref',
    starterLanguage: 'markdown',
    starterCode: `---
title: Mesh Routing & Adaptive Failover
engine: zensical
version: v1.2.0
---

See [[cargo:helios_runtime::RingBuffer]] for queue bounds.`,
    linkedProjectId: 'aether-core',
    linkedDocId: 'aether-pipelines',
    x: 952,
    y: 92,
  },
  {
    id: 'doc-redoc',
    name: 'OpenAPI Spec Portal',
    shortLabel: 'OpenAPI Portal',
    category: 'docs-engine',
    version: 'v3.1',
    ecosystem: 'Nexus Gateway',
    role: 'Interactive REST & Schema Explorer',
    summary:
      'Schema-driven API documentation surface rendering parameters, auth schemes, response payloads, and live sandbox requests from OpenAPI specs.',
    whenToUse:
      'Use for public API references where developers expect executable curl/fetch examples and immediate response inspection.',
    bestPractices: [
      'Keep OpenAPI YAML specs checked into Git alongside gateway handlers for atomic PR reviews.',
      'Tag deprecated routes with sunset dates and link directly to replacement endpoints.',
      'Synchronize schema examples with automated contract tests so docs never drift.',
    ],
    crossRefSyntax: '[[openapi:nexus-gateway/routing]]',
    starterTitle: 'DocAtlas Spec Registration',
    starterLanguage: 'yaml',
    starterCode: `sources:
  - project: nexus-gateway
    engine: openapi
    spec_path: specs/edge-v1.2.0.yaml
    sandbox_enabled: true`,
    linkedProjectId: 'nexus-gateway',
    linkedDocId: 'nexus-edge-contract',
    x: 952,
    y: 184,
  },
  {
    id: 'doc-cargo',
    name: 'Cargo Docs (rustdoc)',
    shortLabel: 'Cargo Docs',
    category: 'docs-engine',
    version: '1.84',
    ecosystem: 'Helios Runtime',
    role: 'Compiled Rust Symbol & Doctest Engine',
    summary:
      'Compiler-integrated Rust documentation generator emitting typed struct/trait signatures, feature-flag badges, and runnable code doctests.',
    whenToUse:
      'Use for all Rust crates so every public struct, trait, safety invariant, and code example is verified by the compiler in CI.',
    bestPractices: [
      'Run RUSTDOCFLAGS="-D warnings" cargo doc --no-deps to fail builds on broken intra-doc links.',
      'Document feature-gated APIs with #[cfg_attr(docsrs, doc(cfg(feature = "...")))].',
      'Include minimal compilable doctests demonstrating real ownership and error handling.',
    ],
    crossRefSyntax: '[[cargo:helios_runtime::RingBuffer]]',
    starterTitle: 'Rustdoc Safety & Doctest Block',
    starterLanguage: 'rust',
    starterCode: `/// Bounded lock-free SPSC ring buffer.
///
/// # Examples
/// \`\`\`
/// use helios_runtime::RingBuffer;
/// let ring = RingBuffer::<u32, 64>::new();
/// assert!(ring.try_push(42).is_ok());
/// \`\`\``,
    linkedProjectId: 'helios-runtime',
    linkedDocId: 'helios-ringbuffer',
    x: 952,
    y: 276,
  },
  {
    id: 'doc-sphinx',
    name: 'Sphinx + Intersphinx',
    shortLabel: 'Sphinx Autodoc',
    category: 'docs-engine',
    version: '8.1',
    ecosystem: 'PyPulse SDK',
    role: 'Python Autodoc & Cross-Inventory Engine',
    summary:
      'Python documentation compiler using autodoc and intersphinx inventories to extract typed signatures, exceptions, and cross-project symbols.',
    whenToUse:
      'Use for Python libraries and scientific SDKs requiring structured parameter/returns/raises directives and cross-inventory linking.',
    bestPractices: [
      'Publish objects.inv artifacts on every release so downstream portals resolve intersphinx links.',
      'Use :py:class: and :py:meth: roles consistently to catch renamed symbols with nitpicky mode (-n).',
      'Pin sphinx-autodoc-typehints so Python 3.12 generic annotations render cleanly.',
    ],
    crossRefSyntax: '[[sphinx:pypulse.client.TelemetryClient]]',
    starterTitle: 'Sphinx Autoclass Directive (reST)',
    starterLanguage: 'rst',
    starterCode: `.. autoclass:: pypulse.client.TelemetryClient
   :members: emit_histogram, flush
   :show-inheritance:`,
    linkedProjectId: 'pypulse-sdk',
    linkedDocId: 'pypulse-telemetry-client',
    x: 952,
    y: 368,
  },
];

export const STACK_EDGES: StackEdge[] = [
  // Languages -> Frameworks
  { id: 'e-go-grpc', from: 'lang-go', to: 'fw-grpc-go', label: 'mesh control', kind: 'runtime' },
  { id: 'e-ts-react', from: 'lang-ts', to: 'fw-react-vite', label: 'typed UI', kind: 'runtime' },
  { id: 'e-rust-tokio', from: 'lang-rust', to: 'fw-tokio', label: 'zero-copy async', kind: 'runtime' },
  { id: 'e-py-asyncio', from: 'lang-python', to: 'fw-asyncio', label: 'async pipelines', kind: 'runtime' },

  // Frameworks -> Protocols
  { id: 'e-grpc-proto', from: 'fw-grpc-go', to: 'proto-protobuf', label: 'xDS streams', kind: 'contract' },
  { id: 'e-react-openapi', from: 'fw-react-vite', to: 'proto-openapi', label: 'typed fetch', kind: 'contract' },
  { id: 'e-tokio-proto', from: 'fw-tokio', to: 'proto-protobuf', label: 'wire codecs', kind: 'contract' },
  { id: 'e-tokio-ffi', from: 'fw-tokio', to: 'proto-ffi', label: 'shared ring', kind: 'contract' },
  { id: 'e-asyncio-openapi', from: 'fw-asyncio', to: 'proto-openapi', label: 'REST ingest', kind: 'contract' },
  { id: 'e-asyncio-ffi', from: 'fw-asyncio', to: 'proto-ffi', label: 'PyO3 bridge', kind: 'contract' },

  // Protocols -> Doc Toolchains
  { id: 'e-proto-zensical', from: 'proto-protobuf', to: 'doc-zensical', label: 'mesh guides', kind: 'toolchain' },
  { id: 'e-openapi-redoc', from: 'proto-openapi', to: 'doc-redoc', label: 'live sandbox', kind: 'toolchain' },
  { id: 'e-ffi-cargo', from: 'proto-ffi', to: 'doc-cargo', label: 'rustdoc safety', kind: 'toolchain' },
  { id: 'e-openapi-sphinx', from: 'proto-openapi', to: 'doc-sphinx', label: 'SDK schemas', kind: 'toolchain' },
  { id: 'e-ffi-sphinx', from: 'proto-ffi', to: 'doc-sphinx', label: 'FFI bindings', kind: 'toolchain' },
];

export const STACK_USE_CASES: StackUseCase[] = [
  {
    id: 'control-plane',
    title: 'Control Plane Mesh',
    subtitle: 'Go → gRPC-Go → Protobuf → Zensical',
    rationale:
      'Best for multi-region routing orchestration and sub-second canary drainage where goroutine concurrency and binary xDS streaming are paramount.',
    nodeIds: ['lang-go', 'fw-grpc-go', 'proto-protobuf', 'doc-zensical'],
    primaryProjectId: 'aether-core',
    primaryDocId: 'aether-mesh-routing',
  },
  {
    id: 'edge-portal',
    title: 'Edge API & Portal',
    subtitle: 'TypeScript → React/Vite → OpenAPI 3.1 → Spec Portal',
    rationale:
      'Best for public REST gateways and interactive developer portals that generate typed clients and live sandboxes from one OpenAPI 3.1 contract.',
    nodeIds: ['lang-ts', 'fw-react-vite', 'proto-openapi', 'doc-redoc'],
    primaryProjectId: 'nexus-gateway',
    primaryDocId: 'nexus-edge-contract',
  },
  {
    id: 'zero-copy-engine',
    title: 'Zero-Copy Engine',
    subtitle: 'Rust → Tokio/io_uring → Lock-Free FFI → Cargo Docs',
    rationale:
      'Best for deterministic packet dispatch queues and WAL storage engines requiring zero GC pauses, cache-aligned memory, and compiler-checked doctests.',
    nodeIds: ['lang-rust', 'fw-tokio', 'proto-ffi', 'doc-cargo'],
    primaryProjectId: 'helios-runtime',
    primaryDocId: 'helios-ringbuffer',
  },
  {
    id: 'telemetry-sdk',
    title: 'Async Telemetry SDK',
    subtitle: 'Python 3.12 → AsyncIO/Pydantic → OpenAPI 3.1 → Sphinx',
    rationale:
      'Best for high-ergonomics data ingestion clients with strict runtime schema validation, adaptive backpressure, and intersphinx symbol linking.',
    nodeIds: ['lang-python', 'fw-asyncio', 'proto-openapi', 'doc-sphinx'],
    primaryProjectId: 'pypulse-sdk',
    primaryDocId: 'pypulse-telemetry-client',
  },
];

export function filterStackNodes(
  nodes: StackNode[],
  options: {
    category?: StackFilterCategory;
    query?: string;
    projectId?: string;
  } = {}
): StackNode[] {
  const category = options.category ?? 'all';
  const query = (options.query ?? '').trim().toLowerCase();
  const projectId = options.projectId && options.projectId !== 'all' ? options.projectId : null;

  return nodes.filter((node) => {
    if (category !== 'all' && node.category !== category) {
      return false;
    }
    if (projectId && node.linkedProjectId !== projectId) {
      return false;
    }
    if (!query) {
      return true;
    }

    const haystack = [
      node.name,
      node.shortLabel,
      node.version,
      node.ecosystem,
      node.role,
      node.summary,
      node.whenToUse,
      node.crossRefSyntax,
      ...node.bestPractices,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function getConnectedStackContext(
  nodeId: string,
  nodes: StackNode[],
  edges: StackEdge[]
): ConnectedStackContext {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const node = nodeMap.get(nodeId) ?? null;

  if (!node) {
    return {
      node: null,
      upstreamNodes: [],
      downstreamNodes: [],
      connectedNodeIds: new Set<string>(),
      connectedEdgeIds: new Set<string>(),
    };
  }

  const upstreamNodes: StackNode[] = [];
  const downstreamNodes: StackNode[] = [];
  const connectedNodeIds = new Set<string>([node.id]);
  const connectedEdgeIds = new Set<string>();

  for (const edge of edges) {
    if (edge.to === node.id) {
      connectedEdgeIds.add(edge.id);
      const source = nodeMap.get(edge.from);
      if (source) {
        upstreamNodes.push(source);
        connectedNodeIds.add(source.id);
      }
    } else if (edge.from === node.id) {
      connectedEdgeIds.add(edge.id);
      const target = nodeMap.get(edge.to);
      if (target) {
        downstreamNodes.push(target);
        connectedNodeIds.add(target.id);
      }
    }
  }

  return {
    node,
    upstreamNodes,
    downstreamNodes,
    connectedNodeIds,
    connectedEdgeIds,
  };
}

export function recommendStackPath(
  useCaseId: StackUseCaseId,
  nodes: StackNode[] = STACK_NODES,
  edges: StackEdge[] = STACK_EDGES,
  useCases: StackUseCase[] = STACK_USE_CASES
): RecommendedStackPath | null {
  const useCase = useCases.find((u) => u.id === useCaseId);
  if (!useCase) return null;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const orderedNodes = useCase.nodeIds
    .map((id) => nodeMap.get(id))
    .filter((n): n is StackNode => Boolean(n));

  const nodeIds = new Set(orderedNodes.map((n) => n.id));
  const edgeIds = new Set<string>();

  for (let i = 0; i < orderedNodes.length - 1; i++) {
    const fromId = orderedNodes[i].id;
    const toId = orderedNodes[i + 1].id;
    const matchingEdge = edges.find((e) => e.from === fromId && e.to === toId);
    if (matchingEdge) {
      edgeIds.add(matchingEdge.id);
    }
  }

  return {
    useCase,
    orderedNodes,
    nodeIds,
    edgeIds,
  };
}
