import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  Gauge,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ENDPOINT_COST_WEIGHTS,
  RATE_LIMIT_HEADERS,
  RATE_LIMIT_TIERS,
  RETRY_SNIPPET_LANGUAGES,
  evaluateRateLimitSimulation,
  generateRateLimitRetrySnippet,
  type RateLimitRetryLanguage,
  type RateLimitTierId,
} from '../utils/apiRateLimits';
import { JsonSchemaTree } from './JsonSchemaTree';

interface ApiRateLimitsSectionProps {
  onOpenRateLimitDoc?: () => void;
}

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const temp = document.createElement('textarea');
    temp.value = text;
    temp.setAttribute('readonly', '');
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    document.body.appendChild(temp);
    temp.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(temp);
    return ok;
  } catch {
    return false;
  }
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export function ApiRateLimitsSection({ onOpenRateLimitDoc }: ApiRateLimitsSectionProps) {
  // Default to a realistic 429 Too Many Requests example on the Pro tier so engineers immediately inspect 429 behavior
  const [selectedTierId, setSelectedTierId] = useState<RateLimitTierId>('pro');
  const [selectedEndpointIdx, setSelectedEndpointIdx] = useState<number>(1);
  const [requestsSent, setRequestsSent] = useState<number>(310);
  const [responseTab, setResponseTab] = useState<'http' | 'json' | 'backoff'>('http');
  const [retryLang, setRetryLang] = useState<RateLimitRetryLanguage>('typescript');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const selectedEndpoint = ENDPOINT_COST_WEIGHTS[selectedEndpointIdx] ?? ENDPOINT_COST_WEIGHTS[0];

  const simulation = useMemo(
    () =>
      evaluateRateLimitSimulation({
        tierId: selectedTierId,
        requestsSentInWindow: requestsSent,
        endpointWeight: selectedEndpoint.weight,
        windowElapsedSeconds: 36,
        endpointPath: selectedEndpoint.path,
      }),
    [selectedTierId, requestsSent, selectedEndpoint.weight, selectedEndpoint.path]
  );

  const maxSliderRequests = useMemo(() => {
    const threshold = Math.ceil(simulation.tier.requestsPerMinute / selectedEndpoint.weight);
    return Math.max(10, Math.round(threshold * 1.25));
  }, [simulation.tier.requestsPerMinute, selectedEndpoint.weight]);

  const retrySnippet = useMemo(
    () => generateRateLimitRetrySnippet(retryLang, selectedTierId, selectedEndpoint.path),
    [retryLang, selectedTierId, selectedEndpoint.path]
  );

  const handleSelectTier = (tierId: RateLimitTierId) => {
    setSelectedTierId(tierId);
    const nextTier = RATE_LIMIT_TIERS.find((t) => t.id === tierId) ?? RATE_LIMIT_TIERS[1];
    // Preserve throttled vs nominal state smoothly when switching tiers
    const threshold = Math.ceil(nextTier.requestsPerMinute / selectedEndpoint.weight);
    if (simulation.status === 429) {
      setRequestsSent(Math.max(threshold, Math.round(threshold * 1.05)));
    } else {
      setRequestsSent(Math.max(1, Math.round(threshold * 0.45)));
    }
  };

  const handlePresetScenario = (mode: 'nominal' | 'throttle') => {
    const threshold = Math.ceil(simulation.tier.requestsPerMinute / selectedEndpoint.weight);
    if (mode === 'throttle') {
      setRequestsSent(Math.max(threshold, Math.round(threshold * 1.08)));
    } else {
      setRequestsSent(Math.max(1, Math.round(threshold * 0.42)));
    }
  };

  const handleCopyPayload = async (label: string, content: string) => {
    const ok = await copyText(content);
    if (ok) {
      setCopiedKey(label);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === label ? null : curr));
      }, 2000);
    }
  };

  const activeCopyContent =
    responseTab === 'http'
      ? simulation.rawHttpResponse
      : responseTab === 'json'
      ? simulation.jsonBodyPretty
      : retrySnippet;

  return (
    <div data-testid="api-rate-limits-section" className="space-y-6">
      {/* Intro & Overview Strip */}
      <section className="rounded-[26px] glass-surface p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
              <Gauge className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Nexus Gateway · Edge Admission Control</span>
            </div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
              API Rate Limiter, Tier Quotas & 429 Handling
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Every authenticated request passing through Nexus Gateway is metered using a
              60-second sliding token bucket scoped to your API key tier. Inspect live quota
              headers including{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                X-RateLimit-Remaining
              </code>{' '}
              on every response and honor{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                Retry-After
              </code>{' '}
              when throttled with{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                429 Too Many Requests
              </code>
              .
            </p>
          </div>

          {onOpenRateLimitDoc && (
            <button
              type="button"
              onClick={onOpenRateLimitDoc}
              data-testid="rate-limits-open-doc-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full glass-inset text-[var(--accent)] hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap shrink-0"
            >
              Read Full Guide in Docs
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Endpoint Request Cost Weights */}
        <div className="pt-4 border-t border-slate-200/60 dark:border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Weighted Request Costs:
          </span>
          {ENDPOINT_COST_WEIGHTS.map((ep) => (
            <span key={ep.path} className="inline-flex items-center gap-1.5">
              <code className="font-mono text-slate-800 dark:text-slate-200">
                {ep.method} {ep.path}
              </code>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-semibold text-[var(--accent)]">
                {ep.weight} {ep.weight === 1 ? 'unit' : 'units'}
              </span>
            </span>
          ))}
        </div>
      </section>

      {/* 1. Tier Limits Comparison Matrix */}
      <section
        aria-labelledby="rate-limit-tiers-heading"
        className="rounded-[26px] glass-surface p-6 space-y-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3
              id="rate-limit-tiers-heading"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              01. Plan Tier Limits & Burst Quotas
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Select any tier row to load its quota ceiling and burst parameters into the live 429 simulator below.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Window: 60s rolling · Weighted units
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table
            data-testid="rate-limits-tier-table"
            className="w-full text-left text-xs border-collapse"
          >
            <thead className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Tier</th>
                <th className="py-3 px-4 font-semibold text-right">Requests / min</th>
                <th className="py-3 px-4 font-semibold text-right">Burst Capacity</th>
                <th className="py-3 px-4 font-semibold text-right">Daily Quota</th>
                <th className="py-3 px-4 font-semibold text-right">Concurrent Streams</th>
                <th className="py-3 px-4 font-semibold">Algorithm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {RATE_LIMIT_TIERS.map((tier) => {
                const isSelected = tier.id === selectedTierId;
                return (
                  <tr
                    key={tier.id}
                    data-testid={`rate-limit-tier-row-${tier.id}`}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-soft)]'
                        : 'bg-white/60 dark:bg-slate-950/30 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleSelectTier(tier.id)}
                        className="text-left group focus:outline-none focus-visible:underline"
                      >
                        <span
                          className={`block font-semibold ${
                            isSelected
                              ? 'text-[var(--accent)]'
                              : 'text-slate-900 dark:text-slate-100 group-hover:text-[var(--accent)]'
                          }`}
                        >
                          {tier.name}
                          {isSelected ? ' · Selected' : ''}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {tier.audience}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatNumber(tier.requestsPerMinute)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatNumber(tier.burstCapacity)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatNumber(tier.dailyQuota)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatNumber(tier.concurrentStreams)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {tier.algorithm}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Rate Limit Response Headers Reference */}
      <section
        aria-labelledby="rate-limit-headers-heading"
        className="rounded-[26px] glass-surface p-6 space-y-4"
      >
        <div>
          <h3
            id="rate-limit-headers-heading"
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          >
            02. Rate Limit Response Headers
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Standard quota telemetry headers attached to every Nexus Gateway HTTP response. Monitor{' '}
            <code className="font-mono text-slate-800 dark:text-slate-200">
              X-RateLimit-Remaining
            </code>{' '}
            to pace workers proactively before hitting HTTP 429.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table
            data-testid="rate-limits-headers-table"
            className="w-full text-left text-xs border-collapse"
          >
            <thead className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Header</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-4 font-semibold">Nominal (200)</th>
                <th className="py-3 px-4 font-semibold">Throttled (429)</th>
                <th className="py-3 px-4 font-semibold">Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {RATE_LIMIT_HEADERS.map((hdr) => (
                <tr key={hdr.name} className="bg-white/60 dark:bg-slate-950/30">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {hdr.name}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {hdr.type}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {hdr.example}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-red-700 dark:text-red-400 whitespace-nowrap">
                    {hdr.throttledExample}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300 leading-relaxed min-w-[260px]">
                    {hdr.description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Interactive Quota Simulator & 429 Too Many Requests Examples */}
      <section
        aria-labelledby="rate-limit-429-heading"
        data-testid="rate-limits-429-section"
        className="rounded-[26px] glass-surface p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3
              id="rate-limit-429-heading"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              03. 429 Too Many Requests Examples & Live Header Simulator
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Test how weighted endpoints exhaust a tier bucket and inspect the exact HTTP 429 headers, RFC 9457 JSON body, and client backoff handlers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="rate-limit-preset-nominal"
              onClick={() => handlePresetScenario('nominal')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full glass-inset text-emerald-700 dark:text-emerald-400 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Nominal (200 OK)
            </button>
            <button
              type="button"
              data-testid="rate-limit-trigger-429"
              onClick={() => handlePresetScenario('throttle')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-red-600 text-white hover:bg-red-700 shadow-xs m3-interactive whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Trigger 429 Burst
            </button>
          </div>
        </div>

        {/* Simulator Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-2xl glass-inset">
          <div className="space-y-1.5">
            <label
              htmlFor="rl-sim-tier"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              Active Plan Tier
            </label>
            <select
              id="rl-sim-tier"
              data-testid="rate-limit-tier-select"
              value={selectedTierId}
              onChange={(e) => handleSelectTier(e.target.value as RateLimitTierId)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              {RATE_LIMIT_TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({formatNumber(t.requestsPerMinute)} units/min)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rl-sim-endpoint"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              Target Endpoint (Cost Weight)
            </label>
            <select
              id="rl-sim-endpoint"
              data-testid="rate-limit-endpoint-select"
              value={selectedEndpointIdx}
              onChange={(e) => setSelectedEndpointIdx(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              {ENDPOINT_COST_WEIGHTS.map((ep, idx) => (
                <option key={ep.path} value={idx}>
                  {ep.method} {ep.path} ({ep.weight}u)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label
                htmlFor="rl-sim-requests"
                className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300"
              >
                <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                Requests in 60s Window
              </label>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatNumber(requestsSent)} reqs ({formatNumber(simulation.effectiveCost)} units)
              </span>
            </div>
            <input
              id="rl-sim-requests"
              data-testid="rate-limit-requests-slider"
              type="range"
              min={1}
              max={maxSliderRequests}
              value={Math.min(requestsSent, maxSliderRequests)}
              onChange={(e) => setRequestsSent(Number(e.target.value))}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>
        </div>

        {/* Live Simulated Header Telemetry Readout */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              HTTP Status
            </p>
            <p
              data-testid="rate-limit-sim-status"
              className={`mt-1 text-sm font-mono font-bold tabular-nums inline-flex items-center gap-1.5 ${
                simulation.status === 429
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {simulation.status === 429 && (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              {simulation.status} {simulation.statusText}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              X-RateLimit-Remaining
            </p>
            <p
              data-testid="rate-limit-sim-remaining"
              className={`mt-1 text-sm font-mono font-bold tabular-nums ${
                simulation.remaining === 0
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {formatNumber(simulation.remaining)} / {formatNumber(simulation.limit)}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Retry-After
            </p>
            <p
              data-testid="rate-limit-sim-retry"
              className="mt-1 text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
            >
              {simulation.retryAfterSeconds !== null ? `${simulation.retryAfterSeconds}s` : 'None (200)'}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/40">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Window Utilization</span>
              <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                {simulation.utilizationPercent}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  simulation.status === 429
                    ? 'bg-red-600 dark:bg-red-500'
                    : simulation.utilizationPercent >= 80
                    ? 'bg-amber-500'
                    : 'bg-[var(--accent)]'
                }`}
                style={{ width: `${simulation.utilizationPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Example Viewer Tabs + Copy Action */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="Rate limit response examples"
              className="inline-flex flex-wrap items-center p-0.5 rounded-full glass-inset"
            >
              <button
                type="button"
                role="tab"
                aria-selected={responseTab === 'http'}
                data-testid="rate-limit-tab-http"
                onClick={() => setResponseTab('http')}
                className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                  responseTab === 'http'
                    ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Raw HTTP {simulation.status} Response
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={responseTab === 'json'}
                data-testid="rate-limit-tab-json"
                onClick={() => setResponseTab('json')}
                className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                  responseTab === 'json'
                    ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                JSON Body Schema
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={responseTab === 'backoff'}
                data-testid="rate-limit-tab-backoff"
                onClick={() => setResponseTab('backoff')}
                className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                  responseTab === 'backoff'
                    ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Retry & Backoff Code
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {responseTab === 'backoff' && (
                <div
                  role="group"
                  aria-label="Backoff example language"
                  className="inline-flex items-center p-0.5 rounded-full glass-inset"
                >
                  {RETRY_SNIPPET_LANGUAGES.map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      data-testid={`rate-limit-lang-${lang.id}`}
                      onClick={() => setRetryLang(lang.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-full m3-interactive whitespace-nowrap ${
                        retryLang === lang.id
                          ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                data-testid="rate-limit-copy-btn"
                onClick={() => handleCopyPayload(responseTab, activeCopyContent)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
              >
                {copiedKey === responseTab ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Example
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>
                {responseTab === 'http'
                  ? `HTTP/2 ${simulation.status} ${simulation.statusText} · ${simulation.tier.name}`
                  : responseTab === 'json'
                  ? `RFC 9457 Problem Details · ${simulation.headers['Content-Type']}`
                  : `Exponential backoff + jitter (${retryLang})`}
              </span>
              <span className="truncate">{simulation.tier.retryGuidance}</span>
            </div>

            {responseTab === 'json' ? (
              <div className="p-4">
                <JsonSchemaTree
                  data={simulation.jsonBody}
                  rootLabel={`rate_limit_${simulation.status}`}
                  defaultExpandDepth={3}
                  testIdPrefix="rate-limit-json-tree"
                />
              </div>
            ) : (
              <pre className="p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                <code data-testid="rate-limit-example-code">{activeCopyContent}</code>
              </pre>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
