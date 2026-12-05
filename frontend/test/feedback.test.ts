import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedbackBody, feedbackError, MAX_MESSAGE } from '../lib/feedback.ts';
import { ownerApi } from '../lib/accountApi.ts';

const ENV = { SDV_API_AUTH_PROXY_KEY: 'proxy-secret', SDV_DATA_API_URL: 'https://api.test' };

test('the body sdv-db accepts: a known category, a trimmed message, a bare path', () => {
  assert.deepEqual(feedbackBody({ category: 'bug', message: '  broken  ', page: '/pricing' }), {
    category: 'bug',
    message: 'broken',
    page: '/pricing',
  });
  assert.equal(typeof feedbackBody({ category: 'spam', message: 'x' }), 'string');
  assert.equal(typeof feedbackBody({ category: 'bug', message: '   ' }), 'string');
  assert.equal(typeof feedbackBody({ category: 'bug', message: 'a\u0000b' }), 'string');
  assert.equal(typeof feedbackBody(null), 'string');
  // code points, as sdv-db counts: 4000 emoji pass, 4001 do not
  assert.equal(typeof feedbackBody({ category: 'bug', message: '😀'.repeat(MAX_MESSAGE) }), 'object');
  assert.equal(typeof feedbackBody({ category: 'bug', message: '😀'.repeat(MAX_MESSAGE + 1) }), 'string');
  // a query or another site is dropped, never sent: it may carry a token
  for (const page of ['/signin/email?token=abc', 'https://evil.test/', '//evil.test', 'pricing', '/\\evil.test', '/a\\b', '/a\nb', '/' + 'a'.repeat(600)]) {
    assert.equal('page' in (feedbackBody({ category: 'bug', message: 'x', page }) as object), false, page);
  }
});

test('sdv-db statuses become our own text', () => {
  assert.equal(feedbackError(429).status, 429);
  assert.equal(feedbackError(403).status, 403);
  assert.equal(feedbackError(500).status, 503);
  assert.equal(feedbackError(401).status, 503); // a wrong proxy key is our fault, not the visitor's
});

function api(responses: [number, unknown][]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: URL, init: RequestInit) => {
    calls.push({ url: String(url), init });
    const [status, body] = responses.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

test('acts for the owner with the proxy key', async () => {
  const { calls, fetchImpl } = api([[201, { id: 1 }]]);
  const res = await ownerApi({ method: 'POST', path: '/v1/me/feedback', owner: 'email:a@x.org', body: { m: 1 } }, ENV, fetchImpl);
  assert.equal(res.status, 201);
  assert.equal(calls[0].url, 'https://api.test/v1/me/feedback');
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(h['X-SDV-Proxy-Key'], 'proxy-secret');
  assert.equal(h['X-SDV-Owner'], 'email:a@x.org');
  assert.equal(h['Authorization'], undefined);
});

test('an email owner without an account gets one, then the call is made once more', async () => {
  const none = { detail: { error: 'no_self_serve_account' } };
  const { calls, fetchImpl } = api([[403, none], [200, { owner: 'email:a@x.org', tier: 'free' }], [201, { id: 1 }]]);
  const res = await ownerApi({ method: 'POST', path: '/v1/me/feedback', owner: 'email:a@x.org', body: {} }, ENV, fetchImpl);
  assert.equal(res.status, 201);
  assert.deepEqual(calls.map((c) => c.url), ['https://api.test/v1/me/feedback', 'https://api.test/v1/auth/account', 'https://api.test/v1/me/feedback']);
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { email: 'a@x.org' });
});

test('no account call for a GitHub owner, another 403, or a refused account', async () => {
  const none = { detail: { error: 'no_self_serve_account' } };
  for (const [owner, responses, n] of [
    ['gh:bob', [[403, none]], 1],
    ['email:a@x.org', [[403, { detail: { error: 'act_as_owner_not_allowed' } }]], 1],
    ['email:a@x.org', [[403, none], [403, {}]], 2], // internal or blocked: stop there
  ] as [string, [number, unknown][], number][]) {
    const { calls, fetchImpl } = api(responses);
    const res = await ownerApi({ method: 'GET', path: '/v1/me/usage', owner }, ENV, fetchImpl);
    assert.equal(res.status, 403);
    assert.equal(calls.length, n, owner);
  }
});

test('never without the proxy key, never over plain http', async () => {
  const { fetchImpl } = api([]);
  const call = { method: 'GET', path: '/v1/me/usage', owner: 'gh:bob' } as const;
  await assert.rejects(ownerApi(call, { ...ENV, SDV_API_AUTH_PROXY_KEY: '' }, fetchImpl));
  await assert.rejects(ownerApi(call, { ...ENV, SDV_DATA_API_URL: 'http://api.test' }, fetchImpl));
});
