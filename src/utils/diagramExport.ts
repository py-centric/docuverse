import {
  STICKY_NOTE_COLOR_META,
  parseSimpleMarkdown,
  type DiagramNodeNote,
  type InlineMarkdownSpan,
  type StickyNoteColor,
} from './diagramNodeNotes';

export type DiagramExportFormat = 'svg' | 'png' | 'pdf';

export interface StandaloneSvgOptions {
  width: number;
  height: number;
  backgroundColor: string;
  padding?: number;
  title?: string;
  cssVars?: Record<string, string>;
  darkMode?: boolean;
  embedStyles?: boolean;
}

export interface PdfPageOptions {
  title?: string;
  marginPt?: number;
}

export interface FormattedDiagramPdfTimelineStep {
  step: number;
  title: string;
  protocol: string;
  elapsedMs: number;
  detail: string;
}

export interface FormattedDiagramPdfOptions {
  title: string;
  projectName?: string;
  kind?: string;
  version?: string;
  updatedAt?: string;
  description?: string;
  notes?: DiagramNodeNote[];
  timelineSteps?: FormattedDiagramPdfTimelineStep[];
  exportedAt?: string;
}

const DEFAULT_CSS_VARS: Record<string, string> = {
  '--accent': '#1d4ed8',
  '--accent-hover': '#1e40af',
  '--accent-soft': '#eff6ff',
  '--accent-border': '#93c5fd',
  '--accent-contrast': '#ffffff',
};

/**
 * Produces a clean, filesystem-safe download filename for a diagram export.
 */
export function sanitizeExportFilename(title: string, ext: DiagramExportFormat): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return `${base || 'architecture-diagram'}.${ext}`;
}

/**
 * Resolves `var(--token)` CSS variable references inside serialized SVG markup.
 */
export function resolveSvgCssVariables(
  markup: string,
  cssVars: Record<string, string> = {}
): string {
  const merged = { ...DEFAULT_CSS_VARS, ...cssVars };
  return markup.replace(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g, (_match, name, fallback) => {
    const resolved = merged[name];
    if (resolved && resolved.trim().length > 0) {
      return resolved.trim();
    }
    if (fallback && fallback.trim().length > 0) {
      return fallback.trim();
    }
    return '#1d4ed8';
  });
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Generates an embedded `<style type="text/css">` stylesheet for standalone SVG vector exports
 * so typography, theme palette tokens, node shapes, and edge labels render identically outside the app.
 */
export function buildEmbeddedSvgCss(options: {
  backgroundColor: string;
  darkMode?: boolean;
  cssVars?: Record<string, string>;
}): string {
  const mergedVars = { ...DEFAULT_CSS_VARS, ...(options.cssVars ?? {}) };
  const isDark = options.darkMode ?? options.backgroundColor.toLowerCase() === '#0f172a';
  const inkColor = isDark ? '#f1f5f9' : '#0f172a';
  const mutedInk = isDark ? '#94a3b8' : '#475569';
  const surfaceBg = isDark ? '#1e293b' : '#ffffff';
  const subtleBorder = isDark ? '#334155' : '#cbd5e1';

  const varLines = Object.entries(mergedVars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');

  return [
    ':root {',
    varLines,
    `  --svg-bg: ${options.backgroundColor};`,
    `  --svg-surface: ${surfaceBg};`,
    `  --svg-ink: ${inkColor};`,
    `  --svg-muted: ${mutedInk};`,
    `  --svg-border: ${subtleBorder};`,
    '}',
    'svg {',
    '  font-family: "Public Sans", "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;',
    '  text-rendering: geometricPrecision;',
    '  shape-rendering: geometricPrecision;',
    '}',
    'text, tspan, foreignObject, .nodeLabel, .label {',
    '  font-family: "Public Sans", "Inter", system-ui, -apple-system, sans-serif;',
    '}',
    '.edgeLabel, .messageText, .loopText, code, pre {',
    '  font-family: "JetBrains Mono", "SFMono-Regular", Menlo, Monaco, Consolas, monospace;',
    '}',
    '.node rect, .node polygon, .node circle, .node ellipse, .actor rect {',
    '  stroke-linejoin: round;',
    '  stroke-linecap: round;',
    '}',
    '.cluster rect {',
    `  stroke: ${subtleBorder};`,
    '  rx: 10px;',
    '  ry: 10px;',
    '}',
    '.edgePath path, .flowchart-link {',
    '  stroke-linecap: round;',
    '  stroke-linejoin: round;',
    '}',
  ].join('\n');
}

/**
 * Wraps raw SVG markup into a self-contained, standalone SVG 1.1 document
 * with XML prolog, explicit dimensions, resolved CSS variables, embedded CSS styles, and solid backdrop.
 */
export function buildStandaloneSvgString(
  rawSvg: string,
  options: StandaloneSvgOptions
): string {
  const padding = Math.max(0, Math.round(options.padding ?? 24));
  const innerW = Math.max(120, Math.ceil(options.width));
  const innerH = Math.max(80, Math.ceil(options.height));
  const totalW = innerW + padding * 2;
  const totalH = innerH + padding * 2;

  let cleaned = resolveSvgCssVariables(rawSvg.trim(), options.cssVars);
  // Strip any existing XML declaration or doctype
  cleaned = cleaned.replace(/^<\?xml[^>]*\?>\s*/i, '').replace(/^<!DOCTYPE[^>]*>\s*/i, '');

  const openTagMatch = cleaned.match(/^<svg\b([^>]*)>/i);
  if (!openTagMatch) {
    throw new Error('Invalid SVG markup: missing root <svg> element.');
  }

  let attrs = openTagMatch[1];
  const innerContent = cleaned.slice(openTagMatch[0].length).replace(/<\/svg>\s*$/i, '');

  // Ensure standard XML namespaces are present
  if (!/\bxmlns=/.test(attrs)) {
    attrs += ' xmlns="http://www.w3.org/2000/svg"';
  }
  if (!/\bxmlns:xlink=/.test(attrs)) {
    attrs += ' xmlns:xlink="http://www.w3.org/1999/xlink"';
  }

  // Extract existing viewBox or derive from innerW x innerH
  const viewBoxMatch = attrs.match(/\bviewBox=["']([^"']+)["']/i);
  let vbX = 0;
  let vbY = 0;
  let vbW = innerW;
  let vbH = innerH;
  if (viewBoxMatch) {
    const parts = viewBoxMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  }

  // Scale padding in viewBox coordinate units so visual margin matches requested pixels
  const scaleX = vbW / innerW;
  const scaleY = vbH / innerH;
  const padX = padding * scaleX;
  const padY = padding * scaleY;
  const nextVbX = Number((vbX - padX).toFixed(2));
  const nextVbY = Number((vbY - padY).toFixed(2));
  const nextVbW = Number((vbW + padX * 2).toFixed(2));
  const nextVbH = Number((vbH + padY * 2).toFixed(2));

  // Normalize root sizing attributes for consistent rendering in standalone viewers
  attrs = attrs
    .replace(/\s+width=["'][^"']*["']/gi, '')
    .replace(/\s+height=["'][^"']*["']/gi, '')
    .replace(/\s+viewBox=["'][^"']*["']/gi, '')
    .replace(/\s+class=["'][^"']*["']/gi, '');

  const safeBg = escapeXmlAttr(options.backgroundColor);
  const titleTag = options.title ? `<title>${escapeXmlAttr(options.title)}</title>` : '';
  const shouldEmbedStyles = options.embedStyles !== false;
  const styleBlock = shouldEmbedStyles
    ? `<defs>\n<style type="text/css"><![CDATA[\n${buildEmbeddedSvgCss({
        backgroundColor: options.backgroundColor,
        darkMode: options.darkMode,
        cssVars: options.cssVars,
      })}\n]]></style>\n</defs>`
    : '';
  const bgRect = `<rect x="${nextVbX}" y="${nextVbY}" width="${nextVbW}" height="${nextVbH}" fill="${safeBg}" />`;

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg${attrs} width="${totalW}" height="${totalH}" viewBox="${nextVbX} ${nextVbY} ${nextVbW} ${nextVbH}">`,
    titleTag,
    styleBlock,
    bgRect,
    innerContent,
    '</svg>',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Decodes a data URL (`data:image/jpeg;base64,...`) into raw bytes.
 */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Malformed data URL.');
  }
  const b64 = dataUrl.slice(commaIdx + 1);
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Builds a standards-compliant, single-page binary PDF 1.4 document embedding
 * a JPEG raster stream (`/Filter /DCTDecode`) with exact byte-offset xref table.
 */
export function buildPdfFromJpegBytes(
  jpegBytes: Uint8Array,
  imageWidthPx: number,
  imageHeightPx: number,
  options: PdfPageOptions = {}
): Uint8Array {
  if (jpegBytes.length === 0) {
    throw new Error('Cannot build PDF from empty image data.');
  }
  const imgW = Math.max(1, Math.round(imageWidthPx));
  const imgH = Math.max(1, Math.round(imageHeightPx));
  const marginPt = Math.max(12, Math.round(options.marginPt ?? 32));

  // Auto-orient standard Letter/A4-like bounding box while preserving diagram aspect ratio
  const aspect = imgW / imgH;
  const maxPageW = aspect >= 1 ? 842 : 595; // A4 landscape vs portrait in PDF points (72pt/in)
  const maxPageH = aspect >= 1 ? 595 : 842;
  const availW = maxPageW - marginPt * 2;
  const availH = maxPageH - marginPt * 2;

  const fitScale = Math.min(availW / imgW, availH / imgH);
  const drawW = Number((imgW * fitScale).toFixed(2));
  const drawH = Number((imgH * fitScale).toFixed(2));
  const offsetX = Number(((maxPageW - drawW) / 2).toFixed(2));
  const offsetY = Number(((maxPageH - drawH) / 2).toFixed(2));

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let cursor = 0;

  const pushStr = (text: string) => {
    const encoded = encoder.encode(text);
    chunks.push(encoded);
    cursor += encoded.length;
  };
  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };

  const offsets: number[] = [0]; // Object 0 is the free head entry

  // Header with binary marker comment (PDF 1.4 spec recommendation)
  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // 1: Catalog
  offsets.push(cursor);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(cursor);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  offsets.push(cursor);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${maxPageW} ${maxPageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (DCTDecode JPEG stream)
  offsets.push(cursor);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Page Content Stream
  const contentStream = `q\n${drawW} 0 0 ${drawH} ${offsetX} ${offsetY} cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);
  offsets.push(cursor);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // Cross-reference table
  const xrefOffset = cursor;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i += 1) {
    const padded = String(offsets[i]).padStart(10, '0');
    pushStr(`${padded} 00000 n \n`);
  }

  const safeTitle = (options.title ?? 'Architecture Diagram')
    .replace(/[()\\]/g, '')
    .slice(0, 120);
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n% ${safeTitle}\n`
  );

  const output = new Uint8Array(cursor);
  let pos = 0;
  for (const chunk of chunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  return output;
}

function toPdfSafeAscii(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, '|')
    .replace(/\u2192/g, '->')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapeFormattedPdfString(input: string): string {
  return toPdfSafeAscii(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapPdfLines(text: string, maxChars: number): string[] {
  const words = toPdfSafeAscii(text).replace(/\s+/g, ' ').trim().split(' ');
  if (words.length === 0 || (words.length === 1 && !words[0])) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function spansToPlainText(spans: InlineMarkdownSpan[]): string {
  return spans
    .map((span) => {
      if (span.type === 'code') return `\`${span.text}\``;
      if (span.type === 'link') return `${span.label} (${span.href})`;
      return span.text;
    })
    .join('');
}

interface FormattedPdfLine {
  text: string;
  font: 'F1' | 'F2' | 'F3';
  size: number;
}

function formatMarkdownNoteForPdf(markdown: string, maxChars = 76): FormattedPdfLine[] {
  const blocks = parseSimpleMarkdown(markdown);
  const lines: FormattedPdfLine[] = [];

  for (const block of blocks) {
    if (block.type === 'heading') {
      const wrapped = wrapPdfLines(spansToPlainText(block.spans), maxChars);
      wrapped.forEach((line) => lines.push({ text: line, font: 'F2', size: 9.5 }));
    } else if (block.type === 'blockquote') {
      const wrapped = wrapPdfLines(`> ${spansToPlainText(block.spans)}`, maxChars);
      wrapped.forEach((line) => lines.push({ text: line, font: 'F1', size: 9 }));
    } else if (block.type === 'code') {
      const codeLines = block.content.split('\n');
      for (const codeLine of codeLines) {
        const wrapped = wrapPdfLines(codeLine || ' ', maxChars - 4);
        if (wrapped.length === 0) {
          lines.push({ text: '  ', font: 'F3', size: 8.5 });
        } else {
          wrapped.forEach((line) => lines.push({ text: `  ${line}`, font: 'F3', size: 8.5 }));
        }
      }
    } else if (block.type === 'list') {
      block.items.forEach((item, idx) => {
        const prefix =
          item.checked === true
            ? '[x] '
            : item.checked === false
            ? '[ ] '
            : block.ordered
            ? `${idx + 1}. `
            : '- ';
        const wrapped = wrapPdfLines(`${prefix}${spansToPlainText(item.spans)}`, maxChars);
        wrapped.forEach((line) => lines.push({ text: line, font: 'F1', size: 9 }));
      });
    } else {
      const wrapped = wrapPdfLines(spansToPlainText(block.spans), maxChars);
      wrapped.forEach((line) => lines.push({ text: line, font: 'F1', size: 9 }));
    }
  }

  return lines;
}

const PDF_NOTE_PALETTE: Record<
  StickyNoteColor,
  { fill: [number, number, number]; stripe: [number, number, number] }
> = {
  amber: { fill: [0.996, 0.965, 0.86], stripe: [0.851, 0.467, 0.024] },
  sky: { fill: [0.91, 0.96, 0.996], stripe: [0.008, 0.518, 0.78] },
  emerald: { fill: [0.89, 0.98, 0.93], stripe: [0.02, 0.588, 0.412] },
  rose: { fill: [0.996, 0.915, 0.93], stripe: [0.882, 0.114, 0.282] },
};

/**
 * Compiles the active architecture diagram (embedded JPEG XObject) together with
 * document metadata, Markdown node sticky notes, and optional flow timeline stages
 * into a multi-page formatted binary PDF 1.4 document.
 */
export function buildFormattedDiagramPdf(
  jpegBytes: Uint8Array,
  imageWidthPx: number,
  imageHeightPx: number,
  options: FormattedDiagramPdfOptions
): Uint8Array {
  if (jpegBytes.length === 0) {
    throw new Error('Cannot build PDF from empty image data.');
  }

  const imgW = Math.max(1, Math.round(imageWidthPx));
  const imgH = Math.max(1, Math.round(imageHeightPx));
  const pageWidth = 612; // US Letter 8.5in * 72pt
  const pageHeight = 792; // US Letter 11in * 72pt
  const marginX = 48;
  const topY = pageHeight - 50;
  const bottomY = 52;
  const contentWidth = pageWidth - marginX * 2;
  const notes = options.notes ?? [];
  const timelineSteps = options.timelineSteps ?? [];

  const pageStreams: string[][] = [[]];
  let currentY = topY;

  const currentStream = () => pageStreams[pageStreams.length - 1];

  const startNewPage = () => {
    pageStreams.push([]);
    currentY = topY;
  };

  const ensureSpace = (neededPt: number) => {
    if (currentY - neededPt < bottomY) {
      startNewPage();
    }
  };

  const drawTextLine = (
    text: string,
    x: number,
    y: number,
    font: 'F1' | 'F2' | 'F3',
    size: number,
    rgb: [number, number, number] = [0.09, 0.13, 0.2]
  ) => {
    currentStream().push(
      `BT /${font} ${size} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(
        3
      )} rg ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapeFormattedPdfString(text)}) Tj ET`
    );
  };

  const drawFilledRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number]
  ) => {
    currentStream().push(
      `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(
        3
      )} rg ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f Q`
    );
  };

  const drawStrokeRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number],
    lineWidth = 0.8
  ) => {
    currentStream().push(
      `q ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(
        3
      )} RG ${lineWidth} w ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(
        1
      )} re S Q`
    );
  };

  const drawRule = (y: number) => {
    currentStream().push(
      `q 0.84 0.87 0.92 RG 0.75 w ${marginX} ${y.toFixed(1)} m ${(
        pageWidth - marginX
      ).toFixed(1)} ${y.toFixed(1)} l S Q`
    );
  };

  // Top Header Block
  drawFilledRect(marginX, currentY + 6, 36, 3, [0.15, 0.34, 0.84]);
  currentY -= 6;
  const kickerParts = [
    options.projectName || 'DocAtlas',
    options.kind ? options.kind.toUpperCase() : 'ARCHITECTURE',
    options.version || '',
  ].filter(Boolean);
  drawTextLine(kickerParts.join('  |  '), marginX, currentY, 'F2', 8.5, [0.15, 0.34, 0.84]);
  currentY -= 20;

  const titleLines = wrapPdfLines(options.title || 'Architecture Diagram', 46);
  for (const line of titleLines) {
    drawTextLine(line, marginX, currentY, 'F2', 18, [0.06, 0.09, 0.16]);
    currentY -= 22;
  }

  if (options.description) {
    const descLines = wrapPdfLines(options.description, 88);
    for (const line of descLines) {
      drawTextLine(line, marginX, currentY, 'F1', 9.8, [0.28, 0.33, 0.42]);
      currentY -= 13.5;
    }
  }

  const metaParts = [
    options.updatedAt ? `Updated ${options.updatedAt}` : '',
    `${notes.length} sticky note${notes.length === 1 ? '' : 's'}`,
    timelineSteps.length > 0 ? `${timelineSteps.length} timeline stages` : '',
    options.exportedAt ? `Exported ${options.exportedAt}` : '',
  ].filter(Boolean);
  currentY -= 2;
  drawTextLine(metaParts.join('  |  '), marginX, currentY, 'F1', 8.3, [0.44, 0.49, 0.57]);
  currentY -= 10;
  drawRule(currentY);
  currentY -= 16;

  // Embedded Diagram Graphic Frame
  const maxDiagramW = contentWidth - 16;
  const maxDiagramH = 290;
  const fitScale = Math.min(maxDiagramW / imgW, maxDiagramH / imgH);
  const drawW = Number((imgW * fitScale).toFixed(2));
  const drawH = Number((imgH * fitScale).toFixed(2));
  const frameH = drawH + 18;
  const frameY = currentY - frameH;
  const imgX = Number((marginX + (contentWidth - drawW) / 2).toFixed(2));
  const imgY = Number((frameY + 9).toFixed(2));

  drawFilledRect(marginX, frameY, contentWidth, frameH, [0.975, 0.982, 0.995]);
  drawStrokeRect(marginX, frameY, contentWidth, frameH, [0.82, 0.86, 0.93], 0.9);
  currentStream().push(`q\n${drawW} 0 0 ${drawH} ${imgX} ${imgY} cm\n/Im0 Do\nQ`);
  currentY = frameY - 22;

  // Sticky Notes Section
  ensureSpace(46);
  drawTextLine(
    `Diagram Node Notes & Annotations (${notes.length})`,
    marginX,
    currentY,
    'F2',
    13,
    [0.07, 0.11, 0.2]
  );
  currentY -= 16;

  if (notes.length === 0) {
    drawTextLine(
      'No custom sticky notes are attached to nodes in this diagram.',
      marginX,
      currentY,
      'F1',
      9.5,
      [0.42, 0.47, 0.55]
    );
    currentY -= 20;
  } else {
    for (const note of notes) {
      const palette = PDF_NOTE_PALETTE[note.color] ?? PDF_NOTE_PALETTE.amber;
      const colorLabel = STICKY_NOTE_COLOR_META[note.color]?.label ?? 'Amber';
      const mdLines = formatMarkdownNoteForPdf(note.markdown, 78);
      const headerText = `${note.nodeLabel}  -  ${note.title}  [${colorLabel}${
        note.pinnedOnCanvas ? ' | Pinned' : ''
      }]`;
      const headerLines = wrapPdfLines(headerText, 74);
      const cardH = headerLines.length * 13 + mdLines.length * 12 + 16;

      ensureSpace(cardH + 10);
      const cardBottomY = currentY - cardH;
      drawFilledRect(marginX, cardBottomY, contentWidth, cardH, palette.fill);
      drawFilledRect(marginX, cardBottomY, 3.5, cardH, palette.stripe);

      let cursorY = currentY - 13;
      for (const hLine of headerLines) {
        drawTextLine(hLine, marginX + 12, cursorY, 'F2', 9.5, [0.09, 0.12, 0.19]);
        cursorY -= 13;
      }
      cursorY -= 2;
      for (const mdLine of mdLines) {
        drawTextLine(mdLine.text, marginX + 12, cursorY, mdLine.font, mdLine.size, [0.16, 0.2, 0.28]);
        cursorY -= 12;
      }
      currentY = cardBottomY - 10;
    }
  }

  // Optional Architecture Flow Timeline Appendix
  if (timelineSteps.length > 0) {
    ensureSpace(54);
    currentY -= 6;
    drawRule(currentY);
    currentY -= 18;
    drawTextLine(
      `Architecture Flow Timeline (${timelineSteps.length} Stages)`,
      marginX,
      currentY,
      'F2',
      12.5,
      [0.07, 0.11, 0.2]
    );
    currentY -= 16;

    for (const step of timelineSteps) {
      const titleLine = `Step ${step.step} (+${step.elapsedMs.toFixed(1)} ms)  |  ${step.title}  [${step.protocol}]`;
      const detailLines = wrapPdfLines(step.detail, 84);
      const blockH = 14 + detailLines.length * 11.5 + 6;
      ensureSpace(blockH + 4);
      drawTextLine(titleLine, marginX, currentY, 'F2', 9.2, [0.14, 0.24, 0.45]);
      currentY -= 12.5;
      for (const dl of detailLines) {
        drawTextLine(dl, marginX + 10, currentY, 'F1', 8.8, [0.25, 0.3, 0.38]);
        currentY -= 11.5;
      }
      currentY -= 5;
    }
  }

  // Page Footers
  const totalPages = pageStreams.length;
  pageStreams.forEach((stream, idx) => {
    stream.push(
      `BT /F1 8 Tf 0.46 0.50 0.58 rg ${marginX} 26 Td (${escapeFormattedPdfString(
        `DocAtlas Architecture Brief - ${options.title}`
      )}) Tj ET`
    );
    stream.push(
      `BT /F1 8 Tf 0.46 0.50 0.58 rg ${(pageWidth - marginX - 58).toFixed(
        1
      )} 26 Td (Page ${idx + 1} of ${totalPages}) Tj ET`
    );
  });

  // Assemble PDF 1.4 Objects
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5: F3 Courier, 6: Im0 JPEG
  // Pages start at 7: Page i = 7 + i*2, Content i = 8 + i*2
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLength = 0;

  const pushStr = (str: string) => {
    const encoded = encoder.encode(str);
    chunks.push(encoded);
    byteLength += encoded.length;
  };
  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const writeObjStr = (id: number, body: string) => {
    offsets[id] = byteLength;
    pushStr(`${id} 0 obj\n${body}\nendobj\n`);
  };

  const pageObjIds = pageStreams.map((_, i) => 7 + i * 2);

  writeObjStr(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writeObjStr(
    2,
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${
      pageObjIds.length
    } >>`
  );
  writeObjStr(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  writeObjStr(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  writeObjStr(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');

  offsets[6] = byteLength;
  pushStr(
    `6 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  pageStreams.forEach((streamLines, i) => {
    const pageObjId = 7 + i * 2;
    const contentObjId = 8 + i * 2;
    const streamData = streamLines.join('\n');
    const streamLen = encoder.encode(streamData).length;

    writeObjStr(
      pageObjId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> /XObject << /Im0 6 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    writeObjStr(
      contentObjId,
      `<< /Length ${streamLen} >>\nstream\n${streamData}\nendstream`
    );
  });

  const xrefOffset = byteLength;
  const totalObjects = 6 + pageStreams.length * 2;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= totalObjects; id += 1) {
    const off = String(offsets[id] ?? 0).padStart(10, '0');
    pushStr(`${off} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const output = new Uint8Array(byteLength);
  let pos = 0;
  for (const chunk of chunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  return output;
}

const SVG_STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
] as const;

/**
 * Clones a live DOM `<svg>`, inlines computed presentation styles (including Tailwind
 * classes and CSS custom properties), and optionally replaces `<foreignObject>` HTML
 * labels with native `<text>` elements so canvas rasterization never taints.
 */
function cloneAndInlineSvgElement(
  sourceSvg: SVGSVGElement,
  options: { replaceForeignObjects: boolean; fallbackTextColor: string }
): { svgMarkup: string; width: number; height: number; cssVars: Record<string, string> } {
  const clone = sourceSvg.cloneNode(true) as SVGSVGElement;

  // Gather active CSS variables from document root
  const rootStyles = window.getComputedStyle(document.documentElement);
  const cssVars: Record<string, string> = {};
  for (const key of Object.keys(DEFAULT_CSS_VARS)) {
    const val = rootStyles.getPropertyValue(key).trim();
    if (val) cssVars[key] = val;
  }

  // Inline computed styles from live nodes onto cloned SVG primitives
  const liveNodes = Array.from(sourceSvg.querySelectorAll('*'));
  const cloneNodes = Array.from(clone.querySelectorAll('*'));
  const count = Math.min(liveNodes.length, cloneNodes.length);

  for (let i = 0; i < count; i += 1) {
    const liveEl = liveNodes[i];
    const cloneEl = cloneNodes[i];
    const tag = liveEl.tagName.toLowerCase();
    if (tag === 'style' || tag === 'defs' || tag === 'foreignobject') continue;

    // Only inline SVG styling on SVG namespace nodes
    if (liveEl.namespaceURI === 'http://www.w3.org/2000/svg') {
      const computed = window.getComputedStyle(liveEl);
      const inlineParts: string[] = [];
      for (const prop of SVG_STYLE_PROPS) {
        const val = computed.getPropertyValue(prop);
        if (val && val !== 'none' && val !== 'normal' && val !== 'auto') {
          inlineParts.push(`${prop}:${val}`);
        } else if (prop === 'fill' && val === 'none') {
          inlineParts.push('fill:none');
        }
      }
      if (inlineParts.length > 0) {
        const existing = cloneEl.getAttribute('style');
        cloneEl.setAttribute('style', existing ? `${existing};${inlineParts.join(';')}` : inlineParts.join(';'));
      }
    }
  }

  // Convert <foreignObject> nodes (used by Mermaid HTML labels) into crisp native SVG <text>
  // so Canvas rasterization (PNG & PDF) is 100% untainted in every browser.
  if (options.replaceForeignObjects) {
    const liveFOs = Array.from(sourceSvg.querySelectorAll('foreignObject'));
    const cloneFOs = Array.from(clone.querySelectorAll('foreignObject'));
    const foCount = Math.min(liveFOs.length, cloneFOs.length);
    const svgNs = 'http://www.w3.org/2000/svg';

    for (let i = 0; i < foCount; i += 1) {
      const liveFo = liveFOs[i];
      const cloneFo = cloneFOs[i];

      const x = Number(cloneFo.getAttribute('x') ?? '0') || 0;
      const y = Number(cloneFo.getAttribute('y') ?? '0') || 0;
      const w = Number(cloneFo.getAttribute('width') ?? '0') || liveFo.getBoundingClientRect().width || 100;
      const h = Number(cloneFo.getAttribute('height') ?? '0') || liveFo.getBoundingClientRect().height || 24;

      const stickyDiv = liveFo.querySelector('[data-sticky-card="true"]');
      if (stickyDiv) {
        const cardStyle = window.getComputedStyle(stickyDiv);
        const cardLines = ((stickyDiv as HTMLElement).innerText || stickyDiv.textContent || '')
          .replace(/\r/g, '')
          .split('\n')
          .map((l) => l.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .slice(0, 5);

        const group = document.createElementNS(svgNs, 'g');
        const rect = document.createElementNS(svgNs, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(w));
        rect.setAttribute('height', String(h));
        rect.setAttribute('rx', '8');
        rect.setAttribute('fill', cardStyle.backgroundColor || '#fffbeb');
        rect.setAttribute('stroke', cardStyle.borderColor || '#d97706');
        rect.setAttribute('stroke-width', '1.2');
        group.appendChild(rect);

        cardLines.forEach((line, idx) => {
          const textEl = document.createElementNS(svgNs, 'text');
          textEl.setAttribute('x', String(x + 9));
          textEl.setAttribute('y', String(y + 16 + idx * 14));
          textEl.setAttribute('fill', cardStyle.color || options.fallbackTextColor);
          textEl.setAttribute('font-size', idx === 0 ? '10.5' : '9.5');
          textEl.setAttribute('font-weight', idx === 0 ? '700' : '500');
          textEl.setAttribute('font-family', 'Public Sans, sans-serif');
          textEl.textContent = line.slice(0, 28);
          group.appendChild(textEl);
        });

        cloneFo.replaceWith(group);
        continue;
      }

      const rawText = (liveFo.textContent ?? '')
        .replace(/\r/g, '')
        .split('\n')
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter(Boolean);

      const innerSpan = liveFo.querySelector('span, div, p') ?? liveFo;
      const computed = window.getComputedStyle(innerSpan);
      const color = computed.color || options.fallbackTextColor;
      const fontSize = computed.fontSize || '13px';
      const fontWeight = computed.fontWeight || '500';
      const fontFamily = computed.fontFamily || 'Public Sans, sans-serif';

      const textEl = document.createElementNS(svgNs, 'text');
      textEl.setAttribute('x', String(x + w / 2));
      textEl.setAttribute('y', String(y + h / 2));
      textEl.setAttribute('text-anchor', 'middle');
      textEl.setAttribute('dominant-baseline', 'central');
      textEl.setAttribute('fill', color);
      textEl.setAttribute('font-size', fontSize);
      textEl.setAttribute('font-weight', fontWeight);
      textEl.setAttribute('font-family', fontFamily);

      const lines = rawText.length > 0 ? rawText : [''];
      if (lines.length === 1) {
        textEl.textContent = lines[0];
      } else {
        const lineHeight = parseFloat(fontSize) * 1.25 || 16;
        const startOffset = -((lines.length - 1) * lineHeight) / 2;
        lines.forEach((line, idx) => {
          const tspan = document.createElementNS(svgNs, 'tspan');
          tspan.setAttribute('x', String(x + w / 2));
          tspan.setAttribute('dy', idx === 0 ? String(startOffset) : String(lineHeight));
          tspan.textContent = line;
          textEl.appendChild(tspan);
        });
      }

      cloneFo.replaceWith(textEl);
    }
  }

  // Determine natural dimensions (prefer viewBox over potentially zoomed bounding rect)
  const vb = sourceSvg.viewBox?.baseVal;
  const rect = sourceSvg.getBoundingClientRect();
  const width = vb && vb.width > 0 ? vb.width : rect.width || 960;
  const height = vb && vb.height > 0 ? vb.height : rect.height || 540;

  const serializer = new XMLSerializer();
  const svgMarkup = serializer.serializeToString(clone);

  return { svgMarkup, width, height, cssVars };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function rasterizeSvgToCanvas(
  standaloneSvg: string,
  width: number,
  height: number,
  backgroundColor: string,
  scale = 2
): Promise<HTMLCanvasElement> {
  const encoded = encodeURIComponent(standaloneSvg);
  const dataUri = `data:image/svg+xml;charset=utf-8,${encoded}`;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to rasterize SVG diagram for export.'));
    image.src = dataUri;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable.');
  }

  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Exports a live DOM `<svg>` element as a standalone `.svg`, 2x `.png`, or `.pdf` file.
 */
export async function exportSvgElement(
  svgElement: SVGSVGElement,
  format: DiagramExportFormat,
  options: {
    title: string;
    darkMode: boolean;
    pdfDetails?: Omit<FormattedDiagramPdfOptions, 'title'>;
  }
): Promise<{ filename: string; byteLength: number }> {
  const backgroundColor = options.darkMode ? '#0f172a' : '#ffffff';
  const fallbackTextColor = options.darkMode ? '#f1f5f9' : '#0f172a';
  const padding = 28;
  const filename = sanitizeExportFilename(options.title, format);

  if (format === 'svg') {
    const { svgMarkup, width, height, cssVars } = cloneAndInlineSvgElement(svgElement, {
      replaceForeignObjects: false,
      fallbackTextColor,
    });
    const standalone = buildStandaloneSvgString(svgMarkup, {
      width,
      height,
      padding,
      backgroundColor,
      title: options.title,
      cssVars,
      darkMode: options.darkMode,
      embedStyles: true,
    });
    const blob = new Blob([standalone], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    return { filename, byteLength: blob.size };
  }

  // For PNG and PDF rasterization, convert foreignObjects to native SVG elements to prevent canvas tainting
  const { svgMarkup, width, height, cssVars } = cloneAndInlineSvgElement(svgElement, {
    replaceForeignObjects: true,
    fallbackTextColor,
  });
  const standalone = buildStandaloneSvgString(svgMarkup, {
    width,
    height,
    padding,
    backgroundColor,
    title: options.title,
    cssVars,
    darkMode: options.darkMode,
    embedStyles: true,
  });

  const totalW = Math.max(120, Math.ceil(width)) + padding * 2;
  const totalH = Math.max(80, Math.ceil(height)) + padding * 2;
  const canvas = await rasterizeSvgToCanvas(standalone, totalW, totalH, backgroundColor, 2);

  if (format === 'png') {
    const pngDataUrl = canvas.toDataURL('image/png');
    const pngBytes = dataUrlToBytes(pngDataUrl);
    const blob = new Blob([pngBytes.buffer as ArrayBuffer], { type: 'image/png' });
    triggerBlobDownload(blob, filename);
    return { filename, byteLength: blob.size };
  }

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const jpegBytes = dataUrlToBytes(jpegDataUrl);
  const pdfBytes = buildFormattedDiagramPdf(jpegBytes, canvas.width, canvas.height, {
    title: options.title,
    ...options.pdfDetails,
  });
  const pdfBlob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  triggerBlobDownload(pdfBlob, filename);
  return { filename, byteLength: pdfBlob.size };
}
