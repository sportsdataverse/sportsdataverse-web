import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyNote } from '../lib/platform/key-note.ts';

// The Data API caps `note` at 500 characters counted as code points (pydantic).
// A UTF-16 slice would cut a trailing emoji in half and forward a lone surrogate.
test('keyNote caps at 500 code points without splitting a surrogate pair', () => {
  const note = keyNote('a'.repeat(499) + '😀' + 'b');
  assert.ok(note);
  assert.equal(Array.from(note).length, 500);
  assert.ok(note.endsWith('😀'));
});

test('keyNote trims, caps plain text, and drops blank or non-string input', () => {
  assert.equal(keyNote('  Jane Doe, ACME  '), 'Jane Doe, ACME');
  assert.equal(keyNote('x'.repeat(600))?.length, 500);
  assert.equal(keyNote('   '), undefined);
  assert.equal(keyNote(42), undefined);
  assert.equal(keyNote(undefined), undefined);
});
