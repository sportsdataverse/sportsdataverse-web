import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A refused ping whose body never ended held /snippets/* open for 90 s in the evidence run (PR #216).
test('the view ping cancels its reply instead of leaving it unread', () => {
  const src = readFileSync('components/RegisterView.tsx', 'utf8');
  assert.match(src, /method: "POST" \}\)\s*\.then\(\(r\) => r\.body\?\.cancel\(\)\)\s*\.catch\(\(\) => undefined\)/);
});
