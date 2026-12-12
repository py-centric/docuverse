import { useMemo, useState } from 'react';
import { Check, Code2, Copy, Link2, Sparkles } from 'lucide-react';
import type { AccentTheme, DiagramItem } from '../types/docs';
import {
  BADGE_STYLES,
  EMBED_SNIPPET_FORMATS,
  EMBED_THEMES,
  buildPreviewBadgeSvg,
  generateDiagramEmbedSnippet,
  type BadgeStyle,
  type EmbedSnippetFormat,
  type EmbedThemeMode,
} from '../utils/diagramEmbedSnippet';

interface DiagramMarkdownBadgePanelProps {
  diagram: DiagramItem;
  projectSlug?: string;
  accent: AccentTheme;
  darkMode: boolean;
}

const ACCENT_HEX_MAP: Record<AccentTheme, string> = {
  cobalt: '#1d4ed8',
  emerald: '#047857',
  amber: '#b45309',
  contrast: '#111827',
};

async function copyTextToClipboard(text: string): Promise<boolean> {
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

export function DiagramMarkdownBadgePanel({
  diagram,
  projectSlug,
  accent,
  darkMode,
}: DiagramMarkdownBadgePanelProps) {
  const [format, setFormat] = useState<EmbedSnippetFormat>('markdown-badge-svg');
  const [theme, setTheme] = useState<EmbedThemeMode>('auto');
  const [badgeStyle, setBadgeStyle] = useState<BadgeStyle>('flat');
  const [pinVersion, setPinVersion] = useState<boolean>(true);
  const [customLabel, setCustomLabel] = useState<string>('');
  const [copiedTarget, setCopiedTarget] = useState<'markdown' | 'url' | null>(null);

  const accentHex = ACCENT_HEX_MAP[accent] ?? '#1d4ed8';

  const generated = useMemo(
    () =>
      generateDiagramEmbedSnippet({
        diagramId: diagram.id,
        title: diagram.title,
        version: diagram.version,
        kind: diagram.kind,
        projectSlug,
        format,
        theme,
        badgeStyle,
        pinVersion,
        accentHex,
        customLabel,
      }),
    [
      diagram.id,
      diagram.title,
      diagram.version,
      diagram.kind,
      projectSlug,
      format,
      theme,
      badgeStyle,
      pinVersion,
      accentHex,
      customLabel,
    ]
  );

  const badgePreview = useMemo(
    () =>
      buildPreviewBadgeSvg({
        label: generated.badgeLabel,
        message: generated.badgeMessage,
        style: badgeStyle,
        accentHex,
      }),
    [generated.badgeLabel, generated.badgeMessage, badgeStyle, accentHex]
  );

  const activeFormatMeta =
    EMBED_SNIPPET_FORMATS.find((f) => f.id === format) ?? EMBED_SNIPPET_FORMATS[0];

  const handleCopy = async (target: 'markdown' | 'url') => {
    const value = target === 'markdown' ? generated.markdown : generated.liveSvgUrl;
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((curr) => (curr === target ? null : curr));
      }, 2000);
    }
  };

  return (
    <section
      aria-label="README Markdown badge snippet generator"
      data-testid="diagram-markdown-badge-panel"
      className="rounded-[24px] glass-surface p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-slate-200/60 dark:border-white/10">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Code2 className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              README Markdown Badge & Live SVG Embed
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Embed an auto-updating SVG diagram and clickable status badge in GitHub or GitLab READMEs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="diagram-badge-copy-url-btn"
            onClick={() => handleCopy('url')}
            aria-label="Copy live SVG URL"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full glass-inset text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10 m3-interactive whitespace-nowrap"
          >
            {copiedTarget === 'url' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                URL Copied
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5" />
                Copy SVG URL
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="diagram-badge-copy-btn"
            onClick={() => handleCopy('markdown')}
            aria-label={`Copy ${activeFormatMeta.label} markdown snippet`}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-sm m3-interactive whitespace-nowrap"
          >
            {copiedTarget === 'markdown' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Copied Markdown
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Markdown
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Badge Visual Preview & Format Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            Badge Preview:
          </span>
          <div
            data-testid="diagram-badge-svg-preview"
            className="inline-flex items-center overflow-x-auto max-w-full"
          >
            <svg
              width={badgePreview.width}
              height={badgePreview.height}
              viewBox={`0 0 ${badgePreview.width} ${badgePreview.height}`}
              role="img"
              aria-label={`README badge preview: ${badgePreview.displayLabel} ${badgePreview.displayMessage}`}
              className="shrink-0"
            >
              <clipPath id={`badge-clip-${diagram.id}-${badgeStyle}`}>
                <rect
                  width={badgePreview.width}
                  height={badgePreview.height}
                  rx={badgePreview.radius}
                  fill="#ffffff"
                />
              </clipPath>
              <g clipPath={`url(#badge-clip-${diagram.id}-${badgeStyle})`}>
                <rect
                  width={badgePreview.labelWidth}
                  height={badgePreview.height}
                  fill={theme === 'light' ? '#1e293b' : '#0f172a'}
                />
                <rect
                  x={badgePreview.labelWidth}
                  width={badgePreview.messageWidth}
                  height={badgePreview.height}
                  fill={badgePreview.accentColor}
                />
                <rect
                  width={badgePreview.width}
                  height={badgePreview.height}
                  fill="url(#badge-gloss)"
                  opacity={badgeStyle === 'flat' ? 0.14 : 0}
                />
              </g>
              <defs>
                <linearGradient id="badge-gloss" x2="0" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.3" />
                </linearGradient>
              </defs>
              <text
                x={badgePreview.labelWidth / 2}
                y={badgePreview.height / 2 + 0.5}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#f8fafc"
                fontSize={badgeStyle === 'for-the-badge' ? 10 : 10.5}
                fontWeight={badgeStyle === 'for-the-badge' ? 700 : 600}
                letterSpacing={badgeStyle === 'for-the-badge' ? '0.06em' : '0.01em'}
                fontFamily="Public Sans, system-ui, sans-serif"
              >
                {badgePreview.displayLabel}
              </text>
              <text
                x={badgePreview.labelWidth + badgePreview.messageWidth / 2}
                y={badgePreview.height / 2 + 0.5}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#ffffff"
                fontSize={badgeStyle === 'for-the-badge' ? 10 : 10.5}
                fontWeight={600}
                letterSpacing={badgeStyle === 'for-the-badge' ? '0.05em' : '0.01em'}
                fontFamily="JetBrains Mono, monospace"
              >
                {badgePreview.displayMessage}
              </text>
            </svg>
          </div>
        </div>

        {/* Format Tabs */}
        <div
          role="tablist"
          aria-label="README embed format"
          className="inline-flex flex-wrap items-center p-0.5 rounded-full glass-inset"
        >
          {EMBED_SNIPPET_FORMATS.map((fmt) => {
            const isSelected = format === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`diagram-embed-format-${fmt.id}`}
                onClick={() => {
                  setFormat(fmt.id);
                  setCopiedTarget(null);
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-full m3-interactive whitespace-nowrap ${
                  isSelected
                    ? 'bg-white dark:bg-slate-800 text-[var(--accent)] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {fmt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Configuration Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="space-y-1">
          <label
            htmlFor="badge-style-select"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            Badge Style
          </label>
          <select
            id="badge-style-select"
            data-testid="diagram-badge-style-select"
            value={badgeStyle}
            onChange={(e) => setBadgeStyle(e.target.value as BadgeStyle)}
            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          >
            {BADGE_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="badge-theme-select"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            Live SVG Theme
          </label>
          <select
            id="badge-theme-select"
            data-testid="diagram-badge-theme-select"
            value={theme}
            onChange={(e) => setTheme(e.target.value as EmbedThemeMode)}
            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          >
            {EMBED_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} {t.id === 'auto' ? `(${darkMode ? 'Dark' : 'Light'} fallback)` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="badge-custom-label"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            Badge Label Override
          </label>
          <input
            id="badge-custom-label"
            data-testid="diagram-badge-label-input"
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder={
              diagram.kind === 'sequence'
                ? 'Sequence SVG'
                : diagram.kind === 'dataflow'
                ? 'Dataflow SVG'
                : 'Architecture SVG'
            }
            className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </div>

        <div className="space-y-1">
          <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Version Reference
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={pinVersion}
            data-testid="diagram-badge-pin-version"
            onClick={() => setPinVersion((v) => !v)}
            className={`w-full px-3 py-1.5 text-xs font-semibold rounded-xl border flex items-center justify-between gap-2 m3-interactive ${
              pinVersion
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1120] text-slate-700 dark:text-slate-200'
            }`}
          >
            <span className="font-mono truncate">
              {pinVersion ? `Pinned (${diagram.version})` : 'Rolling (latest)'}
            </span>
            <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Generated Markdown Snippet Code Box */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] overflow-hidden">
        <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {activeFormatMeta.summary}
          </span>
          <span className="font-mono">README.md</span>
        </div>
        <pre className="p-3.5 text-xs font-mono leading-relaxed whitespace-pre-wrap break-all text-slate-800 dark:text-slate-200">
          <code data-testid="diagram-badge-code">{generated.markdown}</code>
        </pre>
      </div>

      {copiedTarget && (
        <p
          role="status"
          aria-live="polite"
          data-testid="diagram-badge-copy-status"
          className="text-xs font-medium text-emerald-700 dark:text-emerald-400"
        >
          {copiedTarget === 'markdown'
            ? `Copied ${activeFormatMeta.label} snippet for "${diagram.title}" to clipboard.`
            : `Copied live SVG endpoint URL (${generated.liveSvgUrl}) to clipboard.`}
        </p>
      )}
    </section>
  );
}
