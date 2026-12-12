import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPreviewBadgeSvg,
  encodeBadgeSegment,
  escapeMarkdownLabel,
  generateDiagramEmbedSnippet,
  normalizeHexColor,
} from './diagramEmbedSnippet';

test('generateDiagramEmbedSnippet builds markdown badge + live SVG snippet with version pin', () => {
  const result = generateDiagramEmbedSnippet({
    diagramId: 'diag-system-arch',
    title: 'Multi-Repo System Architecture',
    version: 'v1.2.0',
    kind: 'architecture',
    projectSlug: 'org/aether-core',
    format: 'markdown-badge-svg',
    theme: 'auto',
    badgeStyle: 'flat',
    pinVersion: true,
    accentHex: '#1d4ed8',
  });

  assert.match(result.liveSvgUrl, /\/api\/diagrams\/diag-system-arch\.svg\?.*ref=v1\.2\.0/);
  assert.match(result.liveSvgUrl, /theme=auto/);
  assert.match(result.liveSvgUrl, /styles=embedded/);
  assert.match(result.portalDiagramUrl, /\/diagrams\/diag-system-arch\?version=v1\.2\.0$/);
  assert.match(result.badgeSvgUrl, /style=flat/);
  assert.match(result.badgeSvgUrl, /color=1d4ed8/);
  assert.ok(result.markdown.includes(result.badgeSvgUrl));
  assert.ok(result.markdown.includes(result.liveSvgUrl));
  assert.ok(result.markdown.includes('<!-- org/aether-core -->'));
});

test('generateDiagramEmbedSnippet supports unpinned latest ref and theme-adaptive GitHub <picture>', () => {
  const result = generateDiagramEmbedSnippet({
    diagramId: 'diag-failover-seq',
    title: 'Adaptive Failover [Primary]',
    version: 'v1.2.0',
    kind: 'sequence',
    format: 'html-picture',
    theme: 'dark',
    badgeStyle: 'for-the-badge',
    pinVersion: false,
    accentHex: '#059669',
  });

  assert.match(result.liveSvgUrl, /ref=latest/);
  assert.ok(!result.portalDiagramUrl.includes('version='));
  assert.ok(result.markdown.includes('<picture>'));
  assert.ok(result.markdown.includes('prefers-color-scheme: dark'));
  assert.ok(result.markdown.includes('theme=dark'));
  assert.ok(result.markdown.includes('theme=light'));
  assert.ok(result.markdown.includes('Adaptive Failover \\[Primary\\]'));
});

test('generateDiagramEmbedSnippet supports badge-only and markdown-svg formats', () => {
  const badgeOnly = generateDiagramEmbedSnippet({
    diagramId: 'diag-wal',
    title: 'Helios WAL Storage',
    version: 'v1.4.0',
    kind: 'dataflow',
    format: 'badge-only',
    theme: 'light',
    badgeStyle: 'flat-square',
    pinVersion: true,
    customLabel: 'Live Diagram',
  });

  assert.equal(badgeOnly.badgeLabel, 'Live Diagram');
  assert.ok(badgeOnly.markdown.startsWith('[![Live Diagram:'));
  assert.ok(!badgeOnly.markdown.includes(badgeOnly.liveSvgUrl));

  const svgOnly = generateDiagramEmbedSnippet({
    diagramId: 'diag-wal',
    title: 'Helios WAL Storage',
    version: 'v1.4.0',
    kind: 'dataflow',
    format: 'markdown-svg',
    theme: 'light',
    badgeStyle: 'flat',
    pinVersion: true,
  });

  assert.ok(svgOnly.markdown.includes(svgOnly.liveSvgUrl));
  assert.ok(!svgOnly.markdown.includes(svgOnly.badgeSvgUrl));
});

test('escaping, hex normalization, and badge preview dimensions are deterministic', () => {
  assert.equal(escapeMarkdownLabel('Core [Edge]\nFlow'), 'Core \\[Edge\\] Flow');
  assert.equal(encodeBadgeSegment('v1.2-rc_1'), 'v1.2--rc__1');
  assert.equal(normalizeHexColor('#0af'), '00aaff');
  assert.equal(normalizeHexColor('invalid'), '1d4ed8');

  const flat = buildPreviewBadgeSvg({
    label: 'Architecture SVG',
    message: 'Aether Core · v1.2.0',
    style: 'flat',
    accentHex: '#1d4ed8',
  });
  const ftb = buildPreviewBadgeSvg({
    label: 'Architecture SVG',
    message: 'Aether Core · v1.2.0',
    style: 'for-the-badge',
    accentHex: '#1d4ed8',
  });

  assert.equal(flat.height, 22);
  assert.equal(flat.radius, 4);
  assert.equal(ftb.height, 28);
  assert.equal(ftb.radius, 0);
  assert.equal(ftb.displayLabel, 'ARCHITECTURE SVG');
  assert.ok(ftb.width > flat.width);
});
