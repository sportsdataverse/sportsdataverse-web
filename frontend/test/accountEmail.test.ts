import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalEmail, emailOwner, normalizeEmail, mailKey } from '../lib/accountEmail.ts';

// the same cases sdv-db's tiers.normalize_email / signup_owner answer
test('normalizes like sdv-db and refuses what it refuses', () => {
  assert.equal(normalizeEmail('  Ann@Example.ORG '), 'ann@example.org');
  for (const bad of ['', 'ann', 'ann@', '@x.org', 'ann@x', 'a b@x.org', 'ann@-x.org', `${'a'.repeat(250)}@x.org`, 42, null]) {
    assert.equal(normalizeEmail(bad), null, String(bad));
  }
});

test('the owner drops the +tag, so tagged addresses are one account', () => {
  assert.equal(canonicalEmail('ann+sdv@x.org'), 'ann@x.org');
  assert.equal(canonicalEmail('ann+a+b@x.org'), 'ann@x.org');
  assert.equal(canonicalEmail('+only@x.org'), '+only@x.org');
  assert.equal(emailOwner('ann+1@x.org'), emailOwner('ann+2@x.org'));
  assert.equal(emailOwner('ann@x.org'), 'email:ann@x.org');
});

test('the per-address mail limit folds Gmail dots like sdv-db _cooldown_key, owners stay apart', () => {
  assert.equal(mailKey('email:j.o.hn@gmail.com'), 'email:john@gmail.com');
  assert.equal(mailKey('email:john@googlemail.com'), 'email:john@gmail.com');
  assert.equal(mailKey('email:j.ohn@x.org'), 'email:j.ohn@x.org');
  assert.notEqual(emailOwner('j.ohn@gmail.com'), emailOwner('john@gmail.com'));
});
