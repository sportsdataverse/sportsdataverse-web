import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Db } from 'mongodb';
import { fakeDb } from './fakeDb.ts';
import { MAGIC_TTL_MS, consumeMagicToken, createMagicToken, peekMagicToken } from '../lib/magicLink.ts';

const asDb = (db: unknown) => db as Db;

test('a link signs in its owner once, and is stored only as a hash', async () => {
  const db = asDb(fakeDb().db);
  const token = await createMagicToken(db, 'email:a@x.org', 'a@x.org');
  const stored = await db.collection('magic_links').findOne({});
  assert.ok(stored && !JSON.stringify(stored).includes(token));
  assert.deepEqual(await consumeMagicToken(db, token), { owner: 'email:a@x.org', email: 'a@x.org' });
  assert.equal(await consumeMagicToken(db, token), null);
});

test('an expired link fails and is spent; junk never matches', async () => {
  const db = asDb(fakeDb().db);
  const t0 = new Date(Date.UTC(2026, 11, 5, 12));
  const token = await createMagicToken(db, 'email:a@x.org', 'a@x.org', t0);
  assert.equal(await consumeMagicToken(db, token, new Date(t0.getTime() + MAGIC_TTL_MS)), null);
  assert.equal(await consumeMagicToken(db, token, t0), null); // spent by the failed try
  for (const junk of [undefined, '', 'x', { $ne: null }, 'a'.repeat(44)]) {
    assert.equal(await consumeMagicToken(db, junk), null);
  }
});

test('the page can show whose link it is without spending it; one sign-in spends the rest', async () => {
  const db = asDb(fakeDb().db);
  const a = await createMagicToken(db, 'email:a@x.org', 'a@x.org');
  const b = await createMagicToken(db, 'email:a@x.org', 'a@x.org');
  const other = await createMagicToken(db, 'email:b@x.org', 'b@x.org');
  assert.equal(await peekMagicToken(db, a), 'a@x.org');
  assert.equal(await peekMagicToken(db, a), 'a@x.org'); // still live
  assert.equal(await peekMagicToken(db, 'junk'), null);
  assert.ok(await consumeMagicToken(db, a));
  assert.equal(await consumeMagicToken(db, b), null);
  assert.equal(await peekMagicToken(db, other), 'b@x.org');
});
