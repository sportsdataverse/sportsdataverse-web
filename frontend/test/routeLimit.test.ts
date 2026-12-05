import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeDb } from './fakeDb.ts';
import { rateLimited, clientIp, memberSubject } from '../lib/routeLimit.ts';

test('null while under the limit, then a 429 with Retry-After', async () => {
  const { db } = fakeDb();
  const getDb = async () => db;
  const opts = { limit: 2, windowSec: 60, now: () => new Date(Date.UTC(2026, 11, 5, 12, 0, 10)) };
  assert.equal(await rateLimited('views:1.2.3.4:post', opts, getDb), null);
  assert.equal(await rateLimited('views:1.2.3.4:post', opts, getDb), null);
  const res = await rateLimited('views:1.2.3.4:post', opts, getDb);
  assert.ok(res);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '50');
  assert.equal(await rateLimited('views:5.6.7.8:post', opts, getDb), null); // keys are independent
});

test('fails open when the database is unreachable', async () => {
  const getDb = async () => {
    throw new Error('ECONNREFUSED');
  };
  assert.equal(await rateLimited('beacon:someone', { limit: 1, windowSec: 60 }, getDb), null);
});

test('fails open when the database is slower than the budget', async () => {
  const { db } = fakeDb();
  const getDb = () => new Promise<typeof db>((r) => setTimeout(() => r(db), 200));
  const t0 = Date.now();
  assert.equal(await rateLimited('query:someone', { limit: 0, windowSec: 60 }, getDb, 20), null);
  assert.ok(Date.now() - t0 < 150);
});

test('clientIp takes the first x-forwarded-for hop', () => {
  assert.equal(clientIp(new Request('http://x', { headers: { 'x-forwarded-for': '9.9.9.9, 10.0.0.1' } })), '9.9.9.9');
  assert.equal(clientIp(new Request('http://x')), 'unknown');
});

test('memberSubject keys by login, else by IP, never one shared bucket', () => {
  const req = (ip: string) => new Request('http://x', { headers: { 'x-forwarded-for': ip } });
  assert.equal(memberSubject('octocat', req('1.1.1.1')), 'octocat');
  assert.equal(memberSubject(undefined, req('1.1.1.1')), 'ip:1.1.1.1');
  assert.notEqual(memberSubject(null, req('1.1.1.1')), memberSubject(null, req('2.2.2.2')));
});
