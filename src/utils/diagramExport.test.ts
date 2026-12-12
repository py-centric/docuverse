import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmbeddedSvgCss,
  buildFormattedDiagramPdf,
  buildPdfFromJpegBytes,
  buildStandaloneSvgString,
  resolveSvgCssVariables,
  sanitizeExportFilename,
} from './diagramExport';
import type { DiagramNodeNote } from './diagramNodeNotes';

test('sanitizeExportFilename formats clean lowercase filenames with fallback', () => {
  assert.equal(
    sanitizeExportFilename('Multi-Repo System Architecture (v1.2.0)', 'svg'),
    'multi-repo-system-architecture-v1-2-0.svg'
  );
  assert.equal(
    sanitizeExportFilename('Helios Zero-Copy / WAL Storage!', 'png'),
    'helios-zero-copy-wal-storage.png'
  );
  assert.equal(sanitizeExportFilename('   ', 'pdf'), 'architecture-diagram.pdf');
});

test('resolveSvgCssVariables substitutes custom properties and falls back cleanly', () => {
  const raw = '<path style="stroke: var(--accent); fill: var(--accent-soft, #eee);" />';
  const resolved = resolveSvgCssVariables(raw, {
    '--accent': '#047857',
    '--accent-soft': '#ecfdf5',
  });
  assert.equal(resolved, '<path style="stroke: #047857; fill: #ecfdf5;" />');
});

test('buildStandaloneSvgString outputs valid standalone SVG with embedded CSS styles, namespaces, and backdrop', () => {
  const rawSvg =
    '<svg viewBox="0 0 400 200" class="w-full"><rect x="10" y="10" width="120" height="40" style="stroke:var(--accent)" /></svg>';
  const standalone = buildStandaloneSvgString(rawSvg, {
    width: 400,
    height: 200,
    padding: 20,
    backgroundColor: '#0f172a',
    title: 'Mesh Architecture',
    cssVars: { '--accent': '#60a5fa' },
    darkMode: true,
    embedStyles: true,
  });

  assert.ok(standalone.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(standalone.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(standalone.includes('width="440" height="240"'));
  assert.ok(standalone.includes('viewBox="-20 -20 440 240"'));
  assert.ok(standalone.includes('<title>Mesh Architecture</title>'));
  assert.ok(standalone.includes('<style type="text/css"><![CDATA['), 'Styled SVG must embed a CSS stylesheet');
  assert.ok(standalone.includes('--accent: #60a5fa;'), 'Embedded CSS should include resolved theme tokens');
  assert.ok(standalone.includes('font-family: "Public Sans"'), 'Embedded CSS should declare typography rules');
  assert.ok(standalone.includes('fill="#0f172a"'));
  assert.ok(standalone.includes('stroke:#60a5fa'));
  assert.ok(!standalone.includes('class="w-full"'));

  const lightCss = buildEmbeddedSvgCss({ backgroundColor: '#ffffff', darkMode: false });
  assert.ok(lightCss.includes('--svg-ink: #0f172a;'));
});

test('buildPdfFromJpegBytes generates valid PDF 1.4 with accurate xref offsets and DCTDecode stream', () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pdf = buildPdfFromJpegBytes(fakeJpeg, 1200, 600, { title: 'System Topology' });
  const text = new TextDecoder('latin1').decode(pdf);

  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('/Filter /DCTDecode'));
  assert.ok(text.includes('/Width 1200 /Height 600'));
  assert.ok(text.includes(`/Length ${fakeJpeg.length}`));
  assert.ok(text.includes('%%EOF'));

  // Validate xref byte offsets point directly to each `N 0 obj` declaration
  const xrefMatch = text.match(/xref\n0 6\n0000000000 65535 f \n([\s\S]*?)trailer/);
  assert.ok(xrefMatch, 'xref table should exist');
  const entryLines = xrefMatch[1].trim().split('\n');
  assert.equal(entryLines.length, 5);
  entryLines.forEach((line, idx) => {
    const offset = Number(line.slice(0, 10));
    const slice = text.slice(offset, offset + 10);
    assert.ok(slice.startsWith(`${idx + 1} 0 obj`), `Object ${idx + 1} offset mismatch: got "${slice}"`);
  });
});

test('buildFormattedDiagramPdf compiles diagram graphic, node sticky notes, and timeline stages with valid xref offsets', () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const notes: DiagramNodeNote[] = Array.from({ length: 5 }, (_, idx) => ({
    id: `note-${idx}`,
    surface: 'canvas',
    diagramId: 'interactive-architecture-blueprint',
    nodeId: `bp-node-${idx}`,
    nodeLabel: `Service Node ${idx + 1}`,
    title: `SLA Guard ${idx + 1}`,
    markdown: `### Budget Check\n- [x] Keep **p99** under \`20ms\`\n- Verify shard ${idx + 1}`,
    color: idx % 2 === 0 ? 'amber' : 'sky',
    pinnedOnCanvas: true,
    createdAt: '2026-12-11T10:00:00.000Z',
    updatedAt: '2026-12-11T10:00:00.000Z',
  }));

  const pdf = buildFormattedDiagramPdf(fakeJpeg, 1600, 720, {
    title: 'DocAtlas Interactive Architecture Blueprint',
    projectName: 'Aether Core',
    kind: 'architecture',
    version: 'v1.2.0',
    updatedAt: '2026-12-11',
    description: 'Live multi-repo topology canvas with adaptive failover trace.',
    notes,
    timelineSteps: [
      {
        step: 1,
        title: 'Telemetry Batch Ingestion',
        protocol: 'HTTP/2 + gRPC',
        elapsedMs: 12,
        detail: 'PyPulse SDK flushes compressed latency histograms.',
      },
    ],
    exportedAt: '2026-12-11',
  });

  const text = new TextDecoder('latin1').decode(pdf);
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('/Filter /DCTDecode'));
  assert.ok(text.includes('DocAtlas Interactive Architecture Blueprint'));
  assert.ok(text.includes('Diagram Node Notes & Annotations \\(5\\)'));
  assert.ok(text.includes('SLA Guard 1'));
  assert.ok(text.includes('Telemetry Batch Ingestion'));
  assert.ok(text.includes('Page 2 of 2'));

  const xrefMatch = text.match(/xref\n0 (\d+)\n0000000000 65535 f \n([\s\S]*?)trailer/);
  assert.ok(xrefMatch, 'xref table should exist');
  const totalObj = Number(xrefMatch[1]) - 1;
  const entryLines = xrefMatch[2].trim().split('\n');
  assert.equal(entryLines.length, totalObj);
  entryLines.forEach((line, idx) => {
    const offset = Number(line.slice(0, 10));
    const slice = text.slice(offset, offset + 12);
    assert.ok(slice.startsWith(`${idx + 1} 0 obj`), `Object ${idx + 1} offset mismatch: got "${slice}"`);
  });
});
