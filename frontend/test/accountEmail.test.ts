import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEmail } from '../lib/accountEmail.ts';

// the same cases sdv-db's tiers.normalize_email / signup_owner answer
test('normalizes like sdv-db and refuses what it refuses', () => {
  assert.equal(normalizeEmail('  Ann@Example.ORG '), 'ann@example.org');
  for (const bad of ['', 'ann', 'ann@', '@x.org', 'ann@x', 'a b@x.org', 'ann@-x.org', `${'a'.repeat(250)}@x.org`, 42, null]) {
    assert.equal(normalizeEmail(bad), null, String(bad));
  }
});
