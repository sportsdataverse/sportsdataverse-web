import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keysPost, loadAccount, subscriptionLine, type KeysDeps, type OwnerSend } from '../lib/accountKeys.ts';

const NONE = { detail: { error: 'no_self_serve_account' } };
const NOT_PROVED = { detail: { error: 'address_not_proved' } };
const USAGE = { tier: 'free', metered: true, period: '2026-12', used: 5, quota: 1000, reset_at: '2027-01-01T00:00:00+00:00', rate_per_min: 30, keys: [] };
const KEY = { key_id: 'sdv_abc', disabled: false, created_at: '2026-12-05T00:00:00Z', note: null };

const reply = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });

const SUB = { status: 'active', current_period_end: '2027-01-01T00:00:00+00:00', cancel_at_period_end: false, ends_at: null };

test('the account page loads usage, then keys, then the subscription', async () => {
  const calls: string[] = [];
  const send: OwnerSend = async (method, path) => {
    calls.push(`${method} ${path}`);
    if (path === '/v1/me/subscription') return reply(200, SUB);
    return path === '/v1/me/usage' ? reply(200, USAGE) : reply(200, { owner: 'email:a@x.org', keys: [KEY] });
  };
  assert.deepEqual(await loadAccount(send), { usage: USAGE, keys: [KEY], subscription: SUB });
  assert.deepEqual(calls, ['GET /v1/me/usage', 'GET /v1/me/keys', 'GET /v1/me/subscription']);
});

test('a missing or failing subscription route still loads the page', async () => {
  for (const sub of [() => reply(404), () => reply(503), async () => { throw new Error('down'); }]) {
    const send: OwnerSend = async (_m, path) => {
      if (path === '/v1/me/subscription') return sub();
      return path === '/v1/me/usage' ? reply(200, USAGE) : reply(200, { keys: [KEY] });
    };
    assert.deepEqual(await loadAccount(send), { usage: USAGE, keys: [KEY], subscription: null });
  }
});

test('the plan line says when it renews, ends, or needs a card', () => {
  const fmt = (iso: string) => iso.slice(0, 10);
  assert.equal(subscriptionLine(SUB, fmt), 'Active; renews on 2027-01-01.');
  assert.equal(
    subscriptionLine({ ...SUB, cancel_at_period_end: true, ends_at: '2027-01-01T00:00:00+00:00' }, fmt),
    'Active; ends on 2027-01-01 (it will not renew).'
  );
  assert.match(subscriptionLine({ ...SUB, status: 'past_due' }, fmt) ?? '', /^Payment overdue; update your card/);
  assert.equal(subscriptionLine({ ...SUB, current_period_end: null }, fmt), 'Active.');
  for (const over of [null, { ...SUB, status: null }, { ...SUB, status: 'canceled' }, { ...SUB, status: 'incomplete_expired' }]) {
    assert.equal(subscriptionLine(over, fmt), null);
  }
});

test('the account page says why it cannot load', async () => {
  assert.deepEqual(await loadAccount(async () => reply(403, NONE)), { problem: 'no-plan' });
  // sdv-db#330: an email: owner sdv-db never saw prove its address goes back through sign-in
  assert.deepEqual(await loadAccount(async () => reply(403, NOT_PROVED)), { problem: 'not-proved' });
  assert.deepEqual(await loadAccount(async () => reply(403, { detail: 'the site proxy is not enabled' })), { problem: 'unavailable' });
  assert.deepEqual(await loadAccount(async () => reply(503)), { problem: 'unavailable' });
  assert.deepEqual(await loadAccount(async (_m, p) => (p === '/v1/me/usage' ? reply(200, USAGE) : reply(500))), { problem: 'unavailable' });
  assert.deepEqual(await loadAccount(async () => { throw new Error('down'); }), { problem: 'unavailable' });
});

function run(action: 'issue' | 'revoke', body: unknown, over: Partial<KeysDeps> = {}, answer: () => Promise<Response> = async () => reply(200, {})) {
  const sent: unknown[][] = [];
  const deps: KeysDeps = {
    enabled: true,
    owner: async () => 'email:a@x.org',
    limited: async () => null,
    send: async (...call) => {
      sent.push(call);
      return answer();
    },
    ...over,
  };
  const req = new Request('https://site.test/api/account/keys', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }); // a string goes as is
  return { sent, res: keysPost(req, action, deps) };
}

test('off, signed out, limited, a bad body, a long label or a bad key id never reach sdv-db', async () => {
  const slow = Response.json({ ok: false }, { status: 429 });
  for (const [action, body, over, status] of [
    ['issue', {}, { enabled: false }, 404],
    ['issue', {}, { owner: async () => undefined }, 401],
    ['issue', {}, { limited: async () => slow }, 429],
    ['issue', '{', {}, 400], // malformed JSON is not an empty label
    ['issue', '[]', {}, 400],
    ['revoke', 'null', {}, 400],
    ['issue', { note: 'x'.repeat(501) }, {}, 422],
    ['issue', { note: '😀'.repeat(501) }, {}, 422], // code points, as sdv-db counts
    ['revoke', { key_id: '../keys/other' }, {}, 404],
    ['revoke', {}, {}, 404],
  ] as ['issue' | 'revoke', unknown, Partial<KeysDeps>, number][]) {
    const { sent, res } = run(action, body, over);
    assert.equal((await res).status, status, `${action} ${status}`);
    assert.equal(sent.length, 0);
  }
});

test('a new key: the call sdv-db gets, and the token passed back once', async () => {
  const minted = { key_id: 'sdv_new', owner: 'email:a@x.org', scopes: ['read'], token: 'sdv_secret', note: 'laptop', issued_by: null };
  const { sent, res } = run('issue', { note: '  laptop ', scopes: ['admin'] }, {}, async () => reply(200, minted));
  const out = await res;
  assert.equal(out.status, 200);
  assert.deepEqual(sent, [['email:a@x.org', 'POST', '/v1/me/keys', { note: 'laptop' }]]); // never the scopes asked for
  assert.deepEqual(await out.json(), { ok: true, key_id: 'sdv_new', owner: 'email:a@x.org', token: 'sdv_secret', note: 'laptop' });
});

test('a label of 500 code points is fine', async () => {
  const { sent, res } = run('issue', { note: '😀'.repeat(500) }, {}, async () => reply(200, { key_id: 'k', token: 't' }));
  assert.equal((await res).status, 200);
  assert.equal(sent.length, 1);
});

test('a revoke goes to that key id only', async () => {
  const { sent, res } = run('revoke', { key_id: 'sdv_abc' }, {}, async () => reply(200, { key_id: 'sdv_abc', owner: 'email:a@x.org', revoked: true }));
  const out = await res;
  assert.equal(out.status, 200);
  assert.deepEqual(await out.json(), { ok: true }); // nothing of sdv-db's reply passes through
  assert.deepEqual(sent, [['email:a@x.org', 'POST', '/v1/me/keys/sdv_abc/revoke']]);
});

test('sdv-db refusals become our own text', async () => {
  const cases: ['issue' | 'revoke', Response, number, RegExp, string | null][] = [
    ['issue', reply(409, { detail: 'already holds 1 active key(s) of 1 allowed' }), 409, /Revoke one first/, null],
    ['revoke', reply(404, { detail: 'no key sdv_abc on this account' }), 404, /No such key/, null],
    ['issue', reply(404, { detail: 'Not Found' }), 503, /try again later/i, null], // only a revoke has a key to miss
    ['issue', reply(403, NONE), 403, /no self-serve plan/, null],
    ['revoke', reply(403, NOT_PROVED), 401, /Sign in again/, null], // sdv-db#330: sign in, no retry
    ['issue', reply(403, { detail: 'the site proxy is not enabled' }), 503, /try again later/i, null],
    ['issue', reply(429, {}, { 'Retry-After': '30' }), 429, /try again later/i, '30'],
    ['issue', reply(429, {}, { 'Retry-After': 'Sat, 05 Dec 2026 16:00:00 GMT' }), 429, /try again later/i, null],
    ['issue', reply(200, { key_id: 'sdv_x' }), 503, /try again later/i, null], // no token: never claim success
    ['revoke', reply(500), 503, /try again later/i, null],
  ];
  for (const [action, r, status, text, wait] of cases) {
    const out = await run(action, { key_id: 'sdv_abc' }, {}, async () => r).res;
    assert.equal(out.status, status, `${action} ${r.status}`);
    const body = await out.json();
    assert.match(body.message, text);
    assert.ok(!JSON.stringify(body).includes('already holds')); // sdv-db's own words stay server-side
    assert.equal(out.headers.get('retry-after'), wait);
  }
  const thrown = await run('issue', {}, {}, async () => { throw new Error('down'); }).res;
  assert.equal(thrown.status, 503);
});
