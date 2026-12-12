import type { DocPage, ProjectRepo } from '../types/docs';

export type HighlightColor = 'amber' | 'emerald' | 'sky' | 'rose';
export type PdfAnnotationTool = 'select' | 'highlight' | 'note';

export interface PdfAnnotation {
  id: string;
  docId: string;
  version: string;
  sectionId: string;
  sectionHeading: string;
  quote: string;
  color: HighlightColor;
  note: string;
  author: string;
  createdAt: string;
  resolved: boolean;
}

export interface CreatePdfAnnotationInput {
  docId: string;
  version: string;
  sectionId: string;
  sectionHeading: string;
  quote: string;
  color: HighlightColor;
  note?: string;
  author?: string;
}

export interface TextHighlightSegment {
  text: string;
  annotation?: PdfAnnotation;
  annotationNumber?: number;
}

export interface HighlightColorMeta {
  id: HighlightColor;
  label: string;
  swatchHex: string;
  pdfRgb: [number, number, number];
  pdfBorderRgb: [number, number, number];
  markClass: string;
  badgeClass: string;
}

export const HIGHLIGHT_COLORS: HighlightColor[] = ['amber', 'emerald', 'sky', 'rose'];

export const HIGHLIGHT_COLOR_META: Record<HighlightColor, HighlightColorMeta> = {
  amber: {
    id: 'amber',
    label: 'Amber',
    swatchHex: '#f59e0b',
    pdfRgb: [0.996, 0.953, 0.78],
    pdfBorderRgb: [0.851, 0.467, 0.024],
    markClass: 'bg-amber-200/85 text-slate-950 decoration-amber-500/60',
    badgeClass: 'bg-amber-600 text-white',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    swatchHex: '#10b981',
    pdfRgb: [0.82, 0.98, 0.898],
    pdfBorderRgb: [0.02, 0.588, 0.412],
    markClass: 'bg-emerald-200/85 text-slate-950 decoration-emerald-500/60',
    badgeClass: 'bg-emerald-600 text-white',
  },
  sky: {
    id: 'sky',
    label: 'Sky',
    swatchHex: '#0ea5e9',
    pdfRgb: [0.878, 0.949, 0.996],
    pdfBorderRgb: [0.008, 0.518, 0.78],
    markClass: 'bg-sky-200/85 text-slate-950 decoration-sky-500/60',
    badgeClass: 'bg-sky-600 text-white',
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    swatchHex: '#f43f5e',
    pdfRgb: [0.996, 0.886, 0.906],
    pdfBorderRgb: [0.882, 0.114, 0.282],
    markClass: 'bg-rose-200/85 text-slate-950 decoration-rose-500/60',
    badgeClass: 'bg-rose-600 text-white',
  },
};

export const PDF_ANNOTATIONS_STORAGE_KEY = 'docatlas_pdf_annotations_v1';

export function createPdfAnnotation(
  input: CreatePdfAnnotationInput,
  now = new Date()
): PdfAnnotation {
  const quote = input.quote.replace(/\s+/g, ' ').trim();
  if (!quote) {
    throw new Error('Annotation quote cannot be empty.');
  }

  const author = (input.author ?? 'Reviewer').trim() || 'Reviewer';
  const note = (input.note ?? '').trim();
  const suffix = Math.random().toString(36).slice(2, 7);

  return {
    id: `ann-${now.getTime()}-${suffix}`,
    docId: input.docId,
    version: input.version,
    sectionId: input.sectionId,
    sectionHeading: input.sectionHeading,
    quote: quote.slice(0, 260),
    color: HIGHLIGHT_COLOR_META[input.color] ? input.color : 'amber',
    note,
    author,
    createdAt: now.toISOString(),
    resolved: false,
  };
}

export function updatePdfAnnotation(
  annotations: PdfAnnotation[],
  id: string,
  patch: Partial<Pick<PdfAnnotation, 'note' | 'color' | 'resolved'>>
): PdfAnnotation[] {
  return annotations.map((item) =>
    item.id === id
      ? {
          ...item,
          ...(patch.note !== undefined ? { note: patch.note.trim() } : {}),
          ...(patch.color !== undefined ? { color: patch.color } : {}),
          ...(patch.resolved !== undefined ? { resolved: patch.resolved } : {}),
        }
      : item
  );
}

export function deletePdfAnnotation(
  annotations: PdfAnnotation[],
  id: string
): PdfAnnotation[] {
  return annotations.filter((item) => item.id !== id);
}

export function filterAnnotationsForDoc(
  annotations: PdfAnnotation[],
  docId: string,
  version: string,
  includeResolved = true
): PdfAnnotation[] {
  return annotations.filter(
    (item) =>
      item.docId === docId &&
      item.version === version &&
      (includeResolved || !item.resolved)
  );
}

/**
 * Extracts a clean, sentence-sized quote from a paragraph when a reviewer
 * clicks a passage in Highlight or Inline Note mode without dragging a range.
 */
export function extractSmartSnippetFromParagraph(paragraph: string, maxChars = 140): string {
  const cleaned = paragraph.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const sentenceMatch = cleaned.match(/^(.+?[.!?])(?:\s|$)/);
  if (sentenceMatch && sentenceMatch[1].length >= 18 && sentenceMatch[1].length <= maxChars) {
    return sentenceMatch[1].trim();
  }

  if (cleaned.length <= maxChars) {
    return cleaned;
  }

  const sliced = cleaned.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim();
}

/**
 * Splits paragraph prose into plain and highlighted segments based on active
 * annotations for that section, preserving every character with zero overlap.
 */
export function segmentTextWithHighlights(
  text: string,
  sectionAnnotations: PdfAnnotation[],
  numberLookup?: Map<string, number>
): TextHighlightSegment[] {
  if (!text || sectionAnnotations.length === 0) {
    return [{ text }];
  }

  const lowerText = text.toLowerCase();
  interface MatchSpan {
    start: number;
    end: number;
    annotation: PdfAnnotation;
    annotationNumber: number;
  }

  const spans: MatchSpan[] = [];
  sectionAnnotations.forEach((ann, idx) => {
    const query = ann.quote.trim().toLowerCase();
    if (!query) return;
    const start = lowerText.indexOf(query);
    if (start === -1) return;
    spans.push({
      start,
      end: start + query.length,
      annotation: ann,
      annotationNumber: numberLookup?.get(ann.id) ?? idx + 1,
    });
  });

  if (spans.length === 0) {
    return [{ text }];
  }

  spans.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: MatchSpan[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) continue;
    nonOverlapping.push(span);
    cursor = span.end;
  }

  const segments: TextHighlightSegment[] = [];
  let pos = 0;
  for (const span of nonOverlapping) {
    if (span.start > pos) {
      segments.push({ text: text.slice(pos, span.start) });
    }
    segments.push({
      text: text.slice(span.start, span.end),
      annotation: span.annotation,
      annotationNumber: span.annotationNumber,
    });
    pos = span.end;
  }
  if (pos < text.length) {
    segments.push({ text: text.slice(pos) });
  }

  return segments;
}

export function sanitizePdfFilename(docId: string, version: string, hasAnnotations: boolean): string {
  const safeDoc = docId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const safeVersion = version
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${safeDoc || 'documentation'}-${safeVersion || 'latest'}${
    hasAnnotations ? '-annotated' : ''
  }.pdf`;
}

export function exportAnnotationsAsMarkdown(
  docTitle: string,
  version: string,
  annotations: PdfAnnotation[]
): string {
  const lines: string[] = [
    `# Review Annotations -- ${docTitle} (${version})`,
    '',
    `Total annotations: ${annotations.length}`,
    '',
  ];

  annotations.forEach((ann, index) => {
    const status = ann.resolved ? 'Resolved' : 'Open';
    lines.push(
      `## ${index + 1}. ${ann.sectionHeading} [${HIGHLIGHT_COLOR_META[ann.color].label} · ${status}]`
    );
    lines.push(`> "${ann.quote}"`);
    if (ann.note) {
      lines.push('');
      lines.push(`**Inline Note (${ann.author}):** ${ann.note}`);
    } else {
      lines.push('');
      lines.push(`_Highlighted by ${ann.author}_`);
    }
    lines.push('');
  });

  return lines.join('\n').trim() + '\n';
}

// ---------------------------------------------------------------------------
// Pure Binary PDF 1.4 Generator (Multi-Page Vector Text + Highlight Rectangles)
// ---------------------------------------------------------------------------

function toPdfAscii(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(input: string): string {
  return toPdfAscii(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapTextForPdf(text: string, maxCharsPerLine: number): string[] {
  const words = toPdfAscii(text).replace(/\s+/g, ' ').trim().split(' ');
  if (words.length === 0 || (words.length === 1 && !words[0])) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a standalone, multi-page binary PDF 1.4 document containing
 * the rendered documentation content, vector highlight backdrops, and a
 * numbered reviewer inline-notes appendix.
 */
export function buildAnnotatedPdfBytes(
  doc: DocPage,
  project: ProjectRepo | undefined,
  version: string,
  annotations: PdfAnnotation[]
): Uint8Array {
  const snapshot = doc.snapshots[version] ?? Object.values(doc.snapshots)[0];
  const pageWidth = 612; // US Letter 8.5in * 72pt
  const pageHeight = 792; // US Letter 11in * 72pt
  const marginX = 54;
  const topY = pageHeight - 58;
  const bottomY = 58;
  const contentWidth = pageWidth - marginX * 2;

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
    font: 'F1' | 'F2',
    size: number,
    rgb: [number, number, number] = [0.09, 0.13, 0.2]
  ) => {
    currentStream().push(
      `BT /${font} ${size} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(
        3
      )} rg ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapePdfString(text)}) Tj ET`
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

  const drawRule = (y: number) => {
    currentStream().push(
      `q 0.85 0.88 0.92 RG 0.7 w ${marginX} ${y.toFixed(1)} m ${(pageWidth - marginX).toFixed(
        1
      )} ${y.toFixed(1)} l S Q`
    );
  };

  // Document header block
  drawTextLine(
    `${project?.name ?? doc.projectId}  |  ${doc.category}  |  ${version}`,
    marginX,
    currentY,
    'F2',
    9,
    [0.24, 0.34, 0.56]
  );
  currentY -= 22;

  const titleLines = wrapTextForPdf(doc.title, 44);
  for (const line of titleLines) {
    drawTextLine(line, marginX, currentY, 'F2', 20, [0.06, 0.09, 0.16]);
    currentY -= 25;
  }

  if (snapshot?.summary) {
    currentY -= 2;
    const summaryLines = wrapTextForPdf(snapshot.summary, 82);
    for (const line of summaryLines) {
      ensureSpace(15);
      drawTextLine(line, marginX, currentY, 'F1', 10.5, [0.28, 0.33, 0.41]);
      currentY -= 14.5;
    }
  }

  currentY -= 4;
  drawTextLine(
    `Updated ${snapshot?.updatedAt ?? ''}  |  Commit ${snapshot?.commitSha ?? ''}  |  ${
      annotations.length
    } reviewer annotation${annotations.length === 1 ? '' : 's'}`,
    marginX,
    currentY,
    'F1',
    8.5,
    [0.42, 0.47, 0.54]
  );
  currentY -= 12;
  drawRule(currentY);
  currentY -= 20;

  const annotationIndexById = new Map<string, number>();
  annotations.forEach((ann, idx) => annotationIndexById.set(ann.id, idx + 1));

  // Document sections
  const sections = snapshot?.sections ?? [];
  for (const section of sections) {
    ensureSpace(44);
    drawTextLine(section.heading, marginX, currentY, 'F2', 13.5, [0.07, 0.11, 0.2]);
    currentY -= 18;

    const sectionAnns = annotations.filter((a) => a.sectionId === section.id);
    const bodyLines = wrapTextForPdf(section.body, 86);

    for (const line of bodyLines) {
      ensureSpace(15);
      const lowerLine = line.toLowerCase();
      const matchingAnn = sectionAnns.find((ann) => {
        const probe = toPdfAscii(ann.quote).toLowerCase().slice(0, 28).trim();
        return probe.length >= 6 && (lowerLine.includes(probe) || probe.includes(lowerLine.trim()));
      });

      if (matchingAnn) {
        const meta = HIGHLIGHT_COLOR_META[matchingAnn.color];
        drawFilledRect(marginX - 3, currentY - 3, contentWidth + 6, 13.5, meta.pdfRgb);
      }

      drawTextLine(line, marginX, currentY, 'F1', 10, [0.14, 0.18, 0.25]);
      currentY -= 14;
    }

    // Inline highlight & note callout strips directly beneath the annotated section
    for (const ann of sectionAnns) {
      const idx = annotationIndexById.get(ann.id) ?? 1;
      const meta = HIGHLIGHT_COLOR_META[ann.color];
      const noteText = ann.note
        ? `[#${idx} ${ann.author}] ${ann.note}`
        : `[#${idx} Highlight by ${ann.author}] "${ann.quote}"`;
      const noteLines = wrapTextForPdf(noteText, 78);
      const boxHeight = noteLines.length * 12.5 + 10;

      ensureSpace(boxHeight + 8);
      drawFilledRect(marginX, currentY - boxHeight + 10, contentWidth, boxHeight, meta.pdfRgb);
      drawFilledRect(marginX, currentY - boxHeight + 10, 3.5, boxHeight, meta.pdfBorderRgb);

      let noteY = currentY - 2;
      for (const nl of noteLines) {
        drawTextLine(nl, marginX + 10, noteY, 'F2', 8.8, [0.12, 0.16, 0.22]);
        noteY -= 12.5;
      }
      currentY -= boxHeight + 6;
    }

    if (section.subsections && section.subsections.length > 0) {
      for (const sub of section.subsections) {
        ensureSpace(32);
        currentY -= 4;
        drawTextLine(sub.heading, marginX, currentY, 'F2', 11, [0.13, 0.18, 0.28]);
        currentY -= 15;
        const subTargetId = `${section.id}::${sub.id}`;
        const subAnns = annotations.filter((a) => a.sectionId === subTargetId);
        const subLines = wrapTextForPdf(sub.body, 86);
        for (const sl of subLines) {
          ensureSpace(14);
          const lowerSub = sl.toLowerCase();
          const matchingSubAnn = subAnns.find((ann) => {
            const probe = toPdfAscii(ann.quote).toLowerCase().slice(0, 28).trim();
            return probe.length >= 6 && (lowerSub.includes(probe) || probe.includes(lowerSub.trim()));
          });
          if (matchingSubAnn) {
            const meta = HIGHLIGHT_COLOR_META[matchingSubAnn.color];
            drawFilledRect(marginX - 3, currentY - 3, contentWidth + 6, 13, meta.pdfRgb);
          }
          drawTextLine(sl, marginX, currentY, 'F1', 9.8, [0.18, 0.22, 0.3]);
          currentY -= 13.5;
        }
        for (const ann of subAnns) {
          const idx = annotationIndexById.get(ann.id) ?? 1;
          const meta = HIGHLIGHT_COLOR_META[ann.color];
          const noteText = ann.note
            ? `[#${idx} ${ann.author}] ${ann.note}`
            : `[#${idx} Highlight by ${ann.author}] "${ann.quote}"`;
          const noteLines = wrapTextForPdf(noteText, 78);
          const boxHeight = noteLines.length * 12.5 + 10;

          ensureSpace(boxHeight + 8);
          drawFilledRect(marginX, currentY - boxHeight + 10, contentWidth, boxHeight, meta.pdfRgb);
          drawFilledRect(marginX, currentY - boxHeight + 10, 3.5, boxHeight, meta.pdfBorderRgb);

          let noteY = currentY - 2;
          for (const nl of noteLines) {
            drawTextLine(nl, marginX + 10, noteY, 'F2', 8.8, [0.12, 0.16, 0.22]);
            noteY -= 12.5;
          }
          currentY -= boxHeight + 6;
        }
      }
    }

    if (section.admonition) {
      const admLines = wrapTextForPdf(
        `${section.admonition.title}: ${section.admonition.body}`,
        80
      );
      const admH = admLines.length * 12.5 + 12;
      ensureSpace(admH + 8);
      currentY -= 4;
      drawFilledRect(marginX, currentY - admH + 10, contentWidth, admH, [0.94, 0.96, 0.99]);
      drawFilledRect(marginX, currentY - admH + 10, 3, admH, [0.22, 0.42, 0.82]);
      let admY = currentY - 2;
      for (const al of admLines) {
        drawTextLine(al, marginX + 10, admY, 'F1', 9.2, [0.15, 0.21, 0.32]);
        admY -= 12.5;
      }
      currentY -= admH + 8;
    }

    currentY -= 10;
  }

  // Dedicated Reviewer Annotations & Inline Notes Appendix
  if (annotations.length > 0) {
    ensureSpace(70);
    drawRule(currentY);
    currentY -= 20;
    drawTextLine(
      `Reviewer Annotations & Inline Notes (${annotations.length})`,
      marginX,
      currentY,
      'F2',
      13,
      [0.07, 0.11, 0.2]
    );
    currentY -= 18;

    annotations.forEach((ann, idx) => {
      const meta = HIGHLIGHT_COLOR_META[ann.color];
      const header = `#${idx + 1}  ${ann.sectionHeading}  |  ${meta.label}  |  ${ann.author}${
        ann.resolved ? '  |  Resolved' : ''
      }`;
      const quoteLines = wrapTextForPdf(`"${ann.quote}"`, 80);
      const noteLines = ann.note ? wrapTextForPdf(`Note: ${ann.note}`, 80) : [];
      const blockH = 14 + quoteLines.length * 12 + noteLines.length * 12 + 12;

      ensureSpace(blockH + 6);
      drawFilledRect(marginX, currentY - blockH + 10, 3.5, blockH - 4, meta.pdfBorderRgb);
      drawTextLine(header, marginX + 10, currentY, 'F2', 9, [0.15, 0.2, 0.3]);
      currentY -= 13;
      for (const ql of quoteLines) {
        drawTextLine(ql, marginX + 10, currentY, 'F1', 9, [0.3, 0.35, 0.44]);
        currentY -= 12;
      }
      for (const nl of noteLines) {
        drawTextLine(nl, marginX + 10, currentY, 'F2', 9.2, [0.08, 0.12, 0.2]);
        currentY -= 12;
      }
      currentY -= 10;
    });
  }

  // Add subtle page footers
  const totalPages = pageStreams.length;
  pageStreams.forEach((stream, idx) => {
    stream.push(
      `BT /F1 8 Tf 0.48 0.52 0.60 rg ${marginX} 30 Td (${escapePdfString(
        `DocAtlas Annotated Review PDF - ${doc.title} (${version})`
      )}) Tj ET`
    );
    stream.push(
      `BT /F1 8 Tf 0.48 0.52 0.60 rg ${(pageWidth - marginX - 58).toFixed(
        1
      )} 30 Td (Page ${idx + 1} of ${totalPages}) Tj ET`
    );
  });

  // Assemble PDF 1.4 objects
  // Object layout:
  // 1: Catalog
  // 2: Pages
  // 3: Font F1 (Helvetica)
  // 4: Font F2 (Helvetica-Bold)
  // For each page i (0..N-1):
  //   pageObjId = 5 + i * 2
  //   contentObjId = 6 + i * 2
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // 1-indexed object offsets
  let byteLength = 0;

  const pushStr = (str: string) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  const pageObjIds = pageStreams.map((_, i) => 5 + i * 2);

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const writeObj = (id: number, body: string) => {
    offsets[id] = byteLength;
    pushStr(`${id} 0 obj\n${body}\nendobj\n`);
  };

  writeObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writeObj(
    2,
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${
      pageObjIds.length
    } >>`
  );
  writeObj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  writeObj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  pageStreams.forEach((streamLines, i) => {
    const pageObjId = 5 + i * 2;
    const contentObjId = 6 + i * 2;
    const streamData = streamLines.join('\n');
    const streamByteLen = encoder.encode(streamData).length;

    writeObj(
      pageObjId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    writeObj(
      contentObjId,
      `<< /Length ${streamByteLen} >>\nstream\n${streamData}\nendstream`
    );
  });

  const xrefOffset = byteLength;
  const totalObjects = 4 + pageStreams.length * 2;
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
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

export function triggerPdfBlobDownload(pdfBytes: Uint8Array, filename: string): void {
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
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
