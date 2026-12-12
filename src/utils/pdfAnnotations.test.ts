import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_DOC_PAGES, INITIAL_PROJECTS } from '../data/portalData';
import {
  buildAnnotatedPdfBytes,
  createPdfAnnotation,
  deletePdfAnnotation,
  exportAnnotationsAsMarkdown,
  extractSmartSnippetFromParagraph,
  filterAnnotationsForDoc,
  sanitizePdfFilename,
  segmentTextWithHighlights,
  updatePdfAnnotation,
} from './pdfAnnotations';

test('createPdfAnnotation, updatePdfAnnotation, deletePdfAnnotation manage review annotations cleanly', () => {
  const ann = createPdfAnnotation({
    docId: 'aegis-overview',
    version: 'v2.4',
    sectionId: 'routing',
    sectionHeading: 'Adaptive EWMA Routing',
    quote: '  EWMA latency weights converge within 250ms  ',
    color: 'emerald',
    note: 'Verify p99 convergence SLA with SRE team.',
    author: 'Elena',
  });

  assert.equal(ann.quote, 'EWMA latency weights converge within 250ms');
  assert.equal(ann.color, 'emerald');
  assert.equal(ann.resolved, false);

  const updated = updatePdfAnnotation([ann], ann.id, {
    note: 'Confirmed with SRE: 250ms SLA approved.',
    resolved: true,
  });
  assert.equal(updated[0].resolved, true);
  assert.equal(updated[0].note, 'Confirmed with SRE: 250ms SLA approved.');

  const filteredOpen = filterAnnotationsForDoc(updated, 'aegis-overview', 'v2.4', false);
  assert.equal(filteredOpen.length, 0);

  const remaining = deletePdfAnnotation(updated, ann.id);
  assert.equal(remaining.length, 0);
});

test('segmentTextWithHighlights splits paragraph accurately with zero character loss', () => {
  const paragraph =
    'Aegis computes EWMA latency scores per upstream shard and drains unhealthy replicas automatically.';
  const ann1 = createPdfAnnotation({
    docId: 'doc-1',
    version: 'v1.0',
    sectionId: 'sec-1',
    sectionHeading: 'Routing',
    quote: 'EWMA latency scores',
    color: 'amber',
  });
  const ann2 = createPdfAnnotation({
    docId: 'doc-1',
    version: 'v1.0',
    sectionId: 'sec-1',
    sectionHeading: 'Routing',
    quote: 'drains unhealthy replicas',
    color: 'sky',
    note: 'Check drain timeout default.',
  });

  const segments = segmentTextWithHighlights(paragraph, [ann2, ann1]);
  assert.equal(
    segments.map((s) => s.text).join(''),
    paragraph,
    'Reconstructed text must match original paragraph character-for-character'
  );
  const highlighted = segments.filter((s) => Boolean(s.annotation));
  assert.equal(highlighted.length, 2);
  assert.equal(highlighted[0].text, 'EWMA latency scores');
  assert.equal(highlighted[1].text, 'drains unhealthy replicas');
});

test('extractSmartSnippetFromParagraph returns first complete sentence when bounded', () => {
  const text = 'Zero-copy buffers eliminate heap allocations on hot paths. Fallback queues remain bounded.';
  assert.equal(
    extractSmartSnippetFromParagraph(text),
    'Zero-copy buffers eliminate heap allocations on hot paths.'
  );
});

test('buildAnnotatedPdfBytes emits valid binary PDF 1.4 with reviewer notes embedded', () => {
  const doc = INITIAL_DOC_PAGES[0];
  const project = INITIAL_PROJECTS.find((p) => p.id === doc.projectId);
  const version = project?.latestVersion ?? Object.keys(doc.snapshots)[0];
  const firstSection = doc.snapshots[version].sections[0];
  const quote = extractSmartSnippetFromParagraph(firstSection.body, 72);

  const ann = createPdfAnnotation({
    docId: doc.id,
    version,
    sectionId: firstSection.id,
    sectionHeading: firstSection.heading,
    quote,
    color: 'amber',
    note: 'Add latency benchmark table before release.',
    author: 'Marcus',
  });

  const pdfBytes = buildAnnotatedPdfBytes(doc, project, version, [ann]);
  assert.ok(pdfBytes instanceof Uint8Array);
  assert.ok(pdfBytes.byteLength > 1200, 'Expected non-trivial binary PDF output');

  const decoded = new TextDecoder('latin1').decode(pdfBytes);
  assert.ok(decoded.startsWith('%PDF-1.4\n'), 'PDF must begin with %PDF-1.4 header');
  assert.ok(decoded.trimEnd().endsWith('%%EOF'), 'PDF must terminate with %%EOF trailer');
  assert.ok(
    decoded.includes('Add latency benchmark table before release.'),
    'Inline reviewer note must be embedded in PDF stream'
  );
  assert.ok(
    decoded.includes('Reviewer Annotations & Inline Notes'),
    'Annotated PDF should contain reviewer summary appendix'
  );
});

test('sanitizePdfFilename and exportAnnotationsAsMarkdown produce clean outputs', () => {
  assert.equal(sanitizePdfFilename('aegis-overview', 'v2.4', true), 'aegis-overview-v2.4-annotated.pdf');
  assert.equal(sanitizePdfFilename('aegis-overview', 'v2.4', false), 'aegis-overview-v2.4.pdf');

  const ann = createPdfAnnotation({
    docId: 'aegis-overview',
    version: 'v2.4',
    sectionId: 'intro',
    sectionHeading: 'Architecture Overview',
    quote: 'zero-copy ring buffer',
    color: 'rose',
    note: 'Clarify alignment requirement.',
    author: 'Priya',
  });
  const md = exportAnnotationsAsMarkdown('Aegis Overview', 'v2.4', [ann]);
  assert.ok(md.includes('Clarify alignment requirement.'));
  assert.ok(md.includes('> "zero-copy ring buffer"'));
});
