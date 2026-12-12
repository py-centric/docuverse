export type EmbedSnippetFormat =
  | 'markdown-badge-svg'
  | 'markdown-svg'
  | 'html-picture'
  | 'badge-only';

export type BadgeStyle = 'flat' | 'flat-square' | 'for-the-badge';

export type EmbedThemeMode = 'auto' | 'light' | 'dark';

export interface DiagramEmbedOptions {
  diagramId: string;
  title: string;
  version: string;
  kind: 'architecture' | 'sequence' | 'dataflow';
  projectSlug?: string;
  format: EmbedSnippetFormat;
  theme: EmbedThemeMode;
  badgeStyle: BadgeStyle;
  pinVersion: boolean;
  accentHex?: string;
  customLabel?: string;
  baseUrl?: string;
}

export interface GeneratedEmbedResult {
  markdown: string;
  liveSvgUrl: string;
  portalDiagramUrl: string;
  badgeSvgUrl: string;
  badgeLabel: string;
  badgeMessage: string;
}

export const EMBED_SNIPPET_FORMATS: {
  id: EmbedSnippetFormat;
  label: string;
  summary: string;
}[] = [
  {
    id: 'markdown-badge-svg',
    label: 'Badge + Live SVG',
    summary: 'Clickable README badge paired with a live embedded SVG diagram.',
  },
  {
    id: 'markdown-svg',
    label: 'Live SVG Image',
    summary: 'Compact Markdown image linked directly to the interactive diagram.',
  },
  {
    id: 'html-picture',
    label: 'GitHub Light/Dark',
    summary: 'Theme-adaptive HTML <picture> block switching SVG themes automatically.',
  },
  {
    id: 'badge-only',
    label: 'Badge Only',
    summary: 'Single status badge linking engineers straight to the live architecture view.',
  },
];

export const BADGE_STYLES: { id: BadgeStyle; label: string }[] = [
  { id: 'flat', label: 'Flat' },
  { id: 'flat-square', label: 'Flat Square' },
  { id: 'for-the-badge', label: 'For the Badge' },
];

export const EMBED_THEMES: { id: EmbedThemeMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const DEFAULT_BASE_URL = 'https://docs.docatlas.dev';

/**
 * Escapes text for Markdown alt/link labels so square brackets and newlines never break syntax.
 */
export function escapeMarkdownLabel(value: string): string {
  return value
    .replace(/\r?\n/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .trim();
}

/**
 * Escapes HTML attribute text for `<picture>` / `<img>` / `<a>` embeds.
 */
export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Encodes a segment for Shields-compatible badge URLs (`-` -> `--`, `_` -> `__`, space -> `%20`).
 */
export function encodeBadgeSegment(value: string): string {
  return encodeURIComponent(
    value
      .trim()
      .replace(/-/g, '--')
      .replace(/_/g, '__')
  );
}

/**
 * Sanitizes a hex color into a 6-char hex string without leading `#`.
 */
export function normalizeHexColor(hex?: string): string {
  const cleaned = (hex ?? '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toLowerCase();
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return cleaned
      .split('')
      .map((ch) => `${ch}${ch}`)
      .join('')
      .toLowerCase();
  }
  return '1d4ed8';
}

/**
 * Builds deterministic live SVG, portal deep-link, badge URL, and copy-ready README snippet
 * for any architecture/sequence/dataflow diagram.
 */
export function generateDiagramEmbedSnippet(
  options: DiagramEmbedOptions
): GeneratedEmbedResult {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const slugId = options.diagramId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'architecture-diagram';

  const versionRef = options.pinVersion ? options.version : 'latest';
  const colorHex = normalizeHexColor(options.accentHex);

  const svgParams = new URLSearchParams({
    ref: versionRef,
    theme: options.theme,
    styles: 'embedded',
  });
  const liveSvgUrl = `${baseUrl}/api/diagrams/${slugId}.svg?${svgParams.toString()}`;

  const lightSvgParams = new URLSearchParams({
    ref: versionRef,
    theme: 'light',
    styles: 'embedded',
  });
  const darkSvgParams = new URLSearchParams({
    ref: versionRef,
    theme: 'dark',
    styles: 'embedded',
  });
  const lightSvgUrl = `${baseUrl}/api/diagrams/${slugId}.svg?${lightSvgParams.toString()}`;
  const darkSvgUrl = `${baseUrl}/api/diagrams/${slugId}.svg?${darkSvgParams.toString()}`;

  const portalParams = new URLSearchParams();
  if (options.pinVersion) {
    portalParams.set('version', options.version);
  }
  const portalQuery = portalParams.toString();
  const portalDiagramUrl = `${baseUrl}/diagrams/${slugId}${portalQuery ? `?${portalQuery}` : ''}`;

  const kindLabel =
    options.kind === 'sequence'
      ? 'Sequence SVG'
      : options.kind === 'dataflow'
      ? 'Dataflow SVG'
      : 'Architecture SVG';

  const badgeLabel = (options.customLabel?.trim() || kindLabel).slice(0, 40);
  const badgeMessage = `${options.title.trim() || 'System Diagram'} · ${versionRef}`;

  const badgeParams = new URLSearchParams({
    style: options.badgeStyle,
    color: colorHex,
    labelColor: options.theme === 'light' ? '1e293b' : '0f172a',
  });
  const badgeSvgUrl = `${baseUrl}/api/badges/${encodeBadgeSegment(
    badgeLabel
  )}-${encodeBadgeSegment(badgeMessage)}.svg?${badgeParams.toString()}`;

  const mdAlt = escapeMarkdownLabel(`${options.title} (${versionRef}) -- Live SVG Diagram`);
  const mdBadgeAlt = escapeMarkdownLabel(`${badgeLabel}: ${badgeMessage}`);

  let markdown = '';

  if (options.format === 'badge-only') {
    markdown = `[![${mdBadgeAlt}](${badgeSvgUrl})](${portalDiagramUrl})`;
  } else if (options.format === 'markdown-svg') {
    markdown = `[![${mdAlt}](${liveSvgUrl})](${portalDiagramUrl})`;
  } else if (options.format === 'html-picture') {
    const htmlAlt = escapeHtmlAttr(`${options.title} (${versionRef}) -- Live SVG Architecture Diagram`);
    markdown = [
      `[![${mdBadgeAlt}](${badgeSvgUrl})](${portalDiagramUrl})`,
      '',
      `<a href="${escapeHtmlAttr(portalDiagramUrl)}">`,
      '  <picture>',
      `    <source media="(prefers-color-scheme: dark)" srcset="${escapeHtmlAttr(darkSvgUrl)}" />`,
      `    <source media="(prefers-color-scheme: light)" srcset="${escapeHtmlAttr(lightSvgUrl)}" />`,
      `    <img alt="${htmlAlt}" src="${escapeHtmlAttr(lightSvgUrl)}" />`,
      '  </picture>',
      '</a>',
    ].join('\n');
  } else {
    // Default: markdown-badge-svg
    const repoNote = options.projectSlug ? ` <!-- ${options.projectSlug} -->` : '';
    markdown = [
      `[![${mdBadgeAlt}](${badgeSvgUrl})](${portalDiagramUrl})${repoNote}`,
      '',
      `[![${mdAlt}](${liveSvgUrl})](${portalDiagramUrl})`,
    ].join('\n');
  }

  return {
    markdown,
    liveSvgUrl,
    portalDiagramUrl,
    badgeSvgUrl,
    badgeLabel,
    badgeMessage,
  };
}

/**
 * Generates a crisp standalone SVG badge graphic matching the selected Shields-style layout
 * so engineers can preview the exact README badge in-portal without external network dependencies.
 */
export function buildPreviewBadgeSvg(options: {
  label: string;
  message: string;
  style: BadgeStyle;
  accentHex?: string;
}): {
  width: number;
  height: number;
  labelWidth: number;
  messageWidth: number;
  radius: number;
  accentColor: string;
  displayLabel: string;
  displayMessage: string;
} {
  const isForTheBadge = options.style === 'for-the-badge';
  const displayLabel = isForTheBadge ? options.label.toUpperCase() : options.label;
  const displayMessage = isForTheBadge ? options.message.toUpperCase() : options.message;

  const charWidth = isForTheBadge ? 7.4 : 6.4;
  const padX = isForTheBadge ? 22 : 16;

  const labelWidth = Math.max(64, Math.round(displayLabel.length * charWidth + padX));
  const messageWidth = Math.max(96, Math.round(displayMessage.length * charWidth + padX));
  const width = labelWidth + messageWidth;
  const height = isForTheBadge ? 28 : 22;
  const radius = options.style === 'flat' ? 4 : 0;
  const accentColor = `#${normalizeHexColor(options.accentHex)}`;

  return {
    width,
    height,
    labelWidth,
    messageWidth,
    radius,
    accentColor,
    displayLabel,
    displayMessage,
  };
}
