import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIAGRAM_NODE_NOTES_STORAGE_KEY,
  INITIAL_DIAGRAM_NODE_NOTES,
  deleteDiagramNodeNote,
  getAnnotatedNodeKeysForDiagram,
  getNotesForNode,
  loadDiagramNodeNotes,
  normalizeDiagramNodeKey,
  parseSimpleMarkdown,
  saveDiagramNodeNotes,
  togglePinNodeNote,
  upsertDiagramNodeNote,
} from './diagramNodeNotes';

test('sticky note CRUD and node lookup normalize keys and persist cleanly', () => {
  const created = upsertDiagramNodeNote(
    [],
    {
      surface: 'canvas',
      diagramId: 'interactive-architecture-blueprint',
      nodeId: 'bp-pypulse',
      nodeLabel: 'PyPulse SDK',
      title: 'Backpressure Tuning',
      markdown: '### Cap\n- [x] Limit **max_events** to `256`',
      color: 'sky',
      pinnedOnCanvas: true,
    },
    '2026-12-11T10:00:00.000Z'
  );

  assert.equal(created.length, 1);
  assert.equal(created[0].title, 'Backpressure Tuning');
  assert.equal(created[0].color, 'sky');
  assert.equal(created[0].pinnedOnCanvas, true);

  const updated = upsertDiagramNodeNote(
    created,
    {
      id: created[0].id,
      surface: 'canvas',
      diagramId: 'interactive-architecture-blueprint',
      nodeId: 'bp-pypulse',
      nodeLabel: 'PyPulse SDK',
      title: 'Backpressure Budget',
      markdown: '- [x] Limit **max_events** to `512`',
      color: 'emerald',
      pinnedOnCanvas: false,
    },
    '2026-12-11T10:05:00.000Z'
  );

  assert.equal(updated.length, 1);
  assert.equal(updated[0].title, 'Backpressure Budget');
  assert.equal(updated[0].color, 'emerald');
  assert.equal(updated[0].pinnedOnCanvas, false);

  const toggled = togglePinNodeNote(updated, updated[0].id, '2026-12-11T10:06:00.000Z');
  assert.equal(toggled[0].pinnedOnCanvas, true);

  // Mermaid lookup normalizes extra whitespace and case
  const withMermaid = upsertDiagramNodeNote(toggled, {
    surface: 'mermaid',
    diagramId: 'diag-system-arch',
    nodeId: '  PyPulse   SDK  ',
    nodeLabel: 'PyPulse SDK',
    title: 'Client SDK',
    markdown: 'Batch interval `250ms`',
    color: 'rose',
  });

  const mermaidMatches = getNotesForNode(
    withMermaid,
    'mermaid',
    'diag-system-arch',
    'pypulse sdk'
  );
  assert.equal(mermaidMatches.length, 1);
  assert.equal(mermaidMatches[0].title, 'Client SDK');

  const annotatedKeys = getAnnotatedNodeKeysForDiagram(
    withMermaid,
    'mermaid',
    'diag-system-arch'
  );
  assert.equal(
    annotatedKeys.has(normalizeDiagramNodeKey('mermaid', 'PyPulse SDK')),
    true
  );

  // Round-trip through mock Storage
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  assert.deepEqual(loadDiagramNodeNotes(mockStorage), INITIAL_DIAGRAM_NODE_NOTES);
  saveDiagramNodeNotes(withMermaid, mockStorage);
  assert.ok(store.has(DIAGRAM_NODE_NOTES_STORAGE_KEY));
  const reloaded = loadDiagramNodeNotes(mockStorage);
  assert.equal(reloaded.length, 2);

  const afterDelete = deleteDiagramNodeNote(reloaded, created[0].id);
  assert.equal(afterDelete.length, 1);
});

test('parseSimpleMarkdown parses headings, checklists, code blocks, quotes, and rejects unsafe links', () => {
  const md = [
    '### Retry Policy',
    '> Exponential *jitter* active',
    '- [x] Enable **HTTP/2** multiplexing',
    '- [ ] Cap `max_retries` at 3',
    '1. First stage',
    '2. Second [Runbook](https://docs.example.com/runbook) & [Bad](javascript:alert(1))',
    '```ts',
    'const retries = 3;',
    '```',
  ].join('\n');

  const blocks = parseSimpleMarkdown(md);
  assert.equal(blocks[0].type, 'heading');
  if (blocks[0].type === 'heading') {
    assert.equal(blocks[0].level, 3);
  }

  assert.equal(blocks[1].type, 'blockquote');
  if (blocks[1].type === 'blockquote') {
    assert.equal(blocks[1].spans[1]?.type, 'italic');
  }

  assert.equal(blocks[2].type, 'list');
  if (blocks[2].type === 'list') {
    assert.equal(blocks[2].ordered, false);
    assert.equal(blocks[2].items[0].checked, true);
    assert.equal(blocks[2].items[1].checked, false);
    assert.equal(blocks[2].items[0].spans[1]?.type, 'bold');
    assert.equal(blocks[2].items[1].spans[1]?.type, 'code');
  }

  assert.equal(blocks[3].type, 'list');
  if (blocks[3].type === 'list') {
    assert.equal(blocks[3].ordered, true);
    const secondItemSpans = blocks[3].items[1].spans;
    const safeLink = secondItemSpans.find((s) => s.type === 'link');
    assert.deepEqual(safeLink, {
      type: 'link',
      label: 'Runbook',
      href: 'https://docs.example.com/runbook',
    });
    assert.equal(
      secondItemSpans.some((s) => s.type === 'link' && s.href.startsWith('javascript:')),
      false
    );
  }

  assert.equal(blocks[4].type, 'code');
  if (blocks[4].type === 'code') {
    assert.equal(blocks[4].language, 'ts');
    assert.equal(blocks[4].content, 'const retries = 3;');
  }
});
