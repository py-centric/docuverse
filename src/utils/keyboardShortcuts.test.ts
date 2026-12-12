import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KEYBOARD_SHORTCUTS,
  filterKeyboardShortcuts,
  isEditableEventTarget,
  isQuestionMarkShortcut,
} from './keyboardShortcuts';

test('isQuestionMarkShortcut triggers on ? outside inputs and ignores editable controls or modifiers', () => {
  assert.equal(isQuestionMarkShortcut({ key: '?', target: { tagName: 'DIV' } }), true);
  assert.equal(isQuestionMarkShortcut({ key: '?', ctrlKey: true, target: { tagName: 'DIV' } }), false);
  assert.equal(isQuestionMarkShortcut({ key: '?', metaKey: true, target: { tagName: 'DIV' } }), false);
  assert.equal(isQuestionMarkShortcut({ key: '?', altKey: true, target: { tagName: 'DIV' } }), false);
  assert.equal(isQuestionMarkShortcut({ key: '?', target: { tagName: 'INPUT' } }), false);
  assert.equal(isQuestionMarkShortcut({ key: '?', target: { tagName: 'TEXTAREA' } }), false);
  assert.equal(
    isQuestionMarkShortcut({ key: '?', target: { tagName: 'DIV', isContentEditable: true } }),
    false
  );
  assert.equal(
    isEditableEventTarget({
      tagName: 'DIV',
      getAttribute: (attr) => (attr === 'role' ? 'textbox' : null),
    }),
    true
  );
});

test('filterKeyboardShortcuts narrows catalog by category and free-text query', () => {
  const all = filterKeyboardShortcuts(KEYBOARD_SHORTCUTS, { category: 'all' });
  assert.equal(all.length, KEYBOARD_SHORTCUTS.length);

  const diagramsOnly = filterKeyboardShortcuts(KEYBOARD_SHORTCUTS, { category: 'diagrams' });
  assert.ok(diagramsOnly.length >= 4);
  assert.ok(diagramsOnly.every((s) => s.category === 'diagrams'));

  const bookmarkMatches = filterKeyboardShortcuts(KEYBOARD_SHORTCUTS, { query: 'collection' });
  assert.ok(bookmarkMatches.length >= 2);
  assert.ok(bookmarkMatches.some((s) => s.id === 'open-bookmarks'));
});
