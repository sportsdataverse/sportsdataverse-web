import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedbackBody, feedbackError, feedbackPost, MAX_MESSAGE, type FeedbackDeps } from '../lib/feedback.ts';
import { ownerApi } from '../lib/accountApi.ts';

const ENV = { SDV_API_AUTH_PROXY_KEY: 'proxy-secret', SDV_DATA_API_URL: 'https://api.test' };
const NONE = { detail: { error: 'no_self_serve_account' } };

test('the body sdv-db accepts: a known category, a trimmed message, a bare path', () => {
  assert.deepEqual(feedbackBody({ category: 'bug', message: '  broken  ', page: '/pricing' }), {
    category: 'bug',
    message: 'broken',
    page: '/pricing',
  });
  assert.equal(typeof feedbackBody({ category: 'spam', message: 'x' }), 'string');
  assert.equal(typeof feedbackBody({ category: 'bug', message: '   ' }), 'string');
  assert.equal(typeof feedbackBody({ category: 'bug', message: 'a\u0000b' }), 'string');
  assert.equal(typeof feedbackBody({ category: 'bug', message: 'a\ud800b' }), 'string'); // a lone surrogate
  assert.equal(typeof feedbackBody({ category: 'bug', message: '\x1c\x85 ' }), 'string'); // blank to Python's strip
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
  assert.equal(feedbackError(403, 'no_self_serve_account').status, 403);
  assert.equal(feedbackError(403).status, 503); // the proxy is off: ours to fix, not the visitor's
  assert.equal(feedbackError(429).status, 429);
  assert.equal(feedbackError(422).status, 503); // we checked the body already
  assert.equal(feedbackError(500).status, 503);
  assert.equal(feedbackError(401).status, 503); // a wrong proxy key is our fault, not the visitor's
});

function api(responses: [number, unknown, Record<string, string>?][]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: URL, init: RequestInit) => {
    calls.push({ url: String(url), init });
    const [status, body, headers] = responses.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status, headers });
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
  const { calls, fetchImpl } = api([[403, NONE], [200, { owner: 'email:a@x.org', tier: 'free' }], [201, { id: 1 }]]);
  const res = await ownerApi({ method: 'POST', path: '/v1/me/feedback', owner: 'email:a@x.org', body: {}, createAccount: true }, ENV, fetchImpl);
  assert.equal(res.status, 201);
  assert.deepEqual(calls.map((c) => c.url), ['https://api.test/v1/me/feedback', 'https://api.test/v1/auth/account', 'https://api.test/v1/me/feedback']);
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { email: 'a@x.org' });
  const h = calls[1].init.headers as Record<string, string>;
  assert.equal(h['X-SDV-Proxy-Key'], 'proxy-secret');
  assert.ok(!('X-SDV-Owner' in h));
  assert.ok(!('X-SDV-Client-IP' in h));
});

test('no account call without createAccount, for a GitHub owner, another 403, or a refused account', async () => {
  for (const [owner, responses, n, createAccount = true] of [
    ['email:a@x.org', [[403, NONE]], 1, false],
    ['gh:bob', [[403, NONE]], 1],
    ['email:a@x.org', [[403, { detail: { error: 'act_as_owner_not_allowed' } }]], 1],
    ['email:a@x.org', [[403, NONE], [403, {}]], 2], // internal or blocked: stop there
  ] as [string, [number, unknown][], number, boolean?][]) {
    const first = responses[0][1];
    const { calls, fetchImpl } = api(responses);
    const res = await ownerApi({ method: 'GET', path: '/v1/me/usage', owner, createAccount }, ENV, fetchImpl);
    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), first); // the original refusal, its body still readable
    assert.equal(calls.length, n, owner);
  }
});

test("an account that could not be made for another reason is a 503, never the visitor's fault", async () => {
  for (const status of [404, 429, 503]) {
    const { calls, fetchImpl } = api([[403, NONE], [status, {}]]);
    const res = await ownerApi({ method: 'GET', path: '/v1/me/usage', owner: 'email:a@x.org', createAccount: true }, ENV, fetchImpl);
    assert.equal(res.status, 503, String(status));
    assert.equal(calls.length, 2);
  }
});

test('never without the proxy key, never over plain http', async () => {
  const { fetchImpl } = api([]);
  const call = { method: 'GET', path: '/v1/me/usage', owner: 'gh:bob' } as const;
  await assert.rejects(ownerApi(call, { ...ENV, SDV_API_AUTH_PROXY_KEY: '' }, fetchImpl));
  await assert.rejects(ownerApi(call, { ...ENV, SDV_DATA_API_URL: 'http://api.test' }, fetchImpl));
});

// the route handler, its dependencies stubbed
function post(body: unknown, over: Partial<FeedbackDeps> = {}, reply: () => Promise<Response> = async () => new Response('{}', { status: 201 })) {
  const sent: [string, unknown][] = [];
  const deps: FeedbackDeps = {
    enabled: true,
    owner: async () => 'email:a@x.org',
    limited: async () => null,
    send: async (owner, b) => {
      sent.push([owner, b]);
      return reply();
    },
    ...over,
  };
  const req = new Request('https://site.test/api/feedback', { method: 'POST', body: JSON.stringify(body) });
  return { sent, res: feedbackPost(req, deps) };
}

const GOOD = { category: 'data', message: 'a wrong score', page: '/cfb' };

test('the route: off, signed out, limited and bad bodies never reach sdv-db', async () => {
  const slow = Response.json({ ok: false }, { status: 429 });
  for (const [over, body, status] of [
    [{ enabled: false }, GOOD, 404],
    [{ owner: async () => undefined }, GOOD, 401],
    [{ limited: async () => slow }, GOOD, 429],
    [{}, { category: 'data', message: '' }, 422],
  ] as [Partial<FeedbackDeps>, unknown, number][]) {
    const { sent, res } = post(body, over);
    assert.equal((await res).status, status);
    assert.equal(sent.length, 0, String(status));
  }
});

test('the route: sends the checked body for the owner and answers in our words', async () => {
  const { sent, res } = post({ ...GOOD, extra: 'dropped' });
  const out = await res;
  assert.equal(out.status, 201);
  assert.deepEqual(sent, [['email:a@x.org', GOOD]]);
  assert.match((await out.json()).message, /Thanks/);
});

test('the route: sdv-db failures map to our text, Retry-After only on a 429', async () => {
  const reply = (status: number, body: unknown, headers: Record<string, string> = {}) => async () => new Response(JSON.stringify(body), { status, headers });
  const cases: [() => Promise<Response>, number, RegExp, string | null][] = [
    [reply(403, NONE), 403, /GitHub/, null],
    [reply(403, { detail: 'the site proxy is not enabled' }), 503, /try again later/i, null],
    [reply(422, {}), 503, /try again later/i, null],
    [reply(429, {}, { 'Retry-After': '600' }), 429, /try again later/i, '600'],
    [reply(503, {}, { 'Retry-After': '5' }), 503, /try again later/i, null],
    [async () => { throw new Error('down'); }, 503, /try again later/i, null],
  ];
  for (const [r, status, text, wait] of cases) {
    const out = await post(GOOD, {}, r).res;
    assert.equal(out.status, status);
    assert.match((await out.json()).message, text);
    assert.equal(out.headers.get('retry-after'), wait);
  }
});
