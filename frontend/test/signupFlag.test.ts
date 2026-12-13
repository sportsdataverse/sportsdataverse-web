import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIGNUP_FLAG_TTL_MS, googleEnabled, refreshSignupFlag, signupEnabled, signupKnownOff, untrackedFetch } from '../lib/accountApi.ts';

// The flag lives on globalThis, so these run in order in their own file (node --test
// gives each file its own process).

const ENV = { SDV_DATA_API_URL: 'https://api.test' };

function api(answer: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: URL, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return answer();
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}
const json = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status });
const settle = () => new Promise((r) => setImmediate(r));

test('only {"signup_enabled": true} from GET /v1/auth/status reads as on', async () => {
  const on = api(json(200, { signup_enabled: true }));
  assert.equal(await refreshSignupFlag(ENV, on.fetchImpl, 1), true);
  assert.equal(on.calls[0].url, 'https://api.test/v1/auth/status');
  assert.equal(on.calls[0].init.method, undefined); // a GET, with no key: the route is public
  assert.equal(on.calls[0].init.headers, undefined);

  assert.ok(on.calls[0].init.signal instanceof AbortSignal); // bounded: register() awaits this

  // each a definite answer: off even right after an on
  for (const answer of [
    json(200, { signup_enabled: false }),
    json(200, { signup_enabled: 'true' }),
    json(200, null),
    json(401, { detail: 'missing bearer token' }), // today's catch-all, before sdv-db has the route
    json(404, { signup_enabled: true }),
    () => new Response('<html>', { status: 200 }),
  ]) {
    await refreshSignupFlag(ENV, on.fetchImpl, 1);
    assert.equal(await refreshSignupFlag(ENV, api(answer).fetchImpl, 1), false);
  }
});

test('a preview build asks with the proxy key; production and a keyless preview do not', async () => {
  const preview = api(json(200, { signup_enabled: true, preview: true }));
  const env = { ...ENV, VERCEL_ENV: 'preview', SDV_API_AUTH_PROXY_KEY: 'pk' };
  assert.equal(await refreshSignupFlag(env, preview.fetchImpl, 1), true);
  assert.deepEqual(preview.calls[0].init.headers, { 'X-SDV-Proxy-Key': 'pk' });
  for (const other of [
    { ...env, VERCEL_ENV: 'production' },
    { ...env, VERCEL_ENV: undefined },
    { ...env, SDV_API_AUTH_PROXY_KEY: undefined },
    { ...env, SDV_DATA_API_URL: 'http://api.test' }, // never over plain http
  ]) {
    const off = api(json(200, { signup_enabled: false }));
    assert.equal(await refreshSignupFlag(other, off.fetchImpl, 1), false);
    assert.equal(off.calls[0].init.headers, undefined);
  }
});

const noAnswer = [
  json(502, {}),
  json(503, { detail: 'restarting' }),
  json(408, {}),
  json(429, { detail: 'too many failed authentication attempts; slow down' }),
  // the status line arrived, the body did not (a reset mid-read)
  () => new Response(new ReadableStream({ start: (c) => c.error(new Error('ECONNRESET')) }), { status: 200 }),
  () => {
    throw new TypeError('fetch failed');
  },
  () => {
    throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  },
];

test('no answer (5xx, network error, timeout) keeps the last answer, so a restart signs nobody out', async () => {
  for (const answer of noAnswer) {
    await refreshSignupFlag(ENV, api(json(200, { signup_enabled: true })).fetchImpl, 1);
    assert.equal(await refreshSignupFlag(ENV, api(answer).fetchImpl, 2), true);
    assert.equal(signupEnabled(ENV, 3), true);
    assert.equal(signupKnownOff(ENV), false);
    await refreshSignupFlag(ENV, api(json(200, { signup_enabled: false })).fetchImpl, 4);
    assert.equal(await refreshSignupFlag(ENV, api(answer).fetchImpl, 5), false);
    assert.equal(signupKnownOff(ENV), true); // still the API's own off
  }
});

test('no answer on a cold start is off but unknown: providers hidden, sessions kept', async () => {
  for (const answer of noAnswer) {
    delete (globalThis as { __sdvSignup?: unknown }).__sdvSignup;
    assert.equal(await refreshSignupFlag(ENV, api(answer).fetchImpl, 1), false);
    assert.equal(signupEnabled(ENV, 2), false);
    assert.equal(signupKnownOff(ENV), false); // lib/auth.ts keeps customer tokens on this
  }
  // the first real answer settles it either way
  await refreshSignupFlag(ENV, api(json(401, { detail: 'missing bearer token' })).fetchImpl, 3);
  assert.equal(signupKnownOff(ENV), true);
});

test('answers from the stored flag for a minute, then refreshes once in the background', async () => {
  await refreshSignupFlag(ENV, api(json(200, { signup_enabled: true })).fetchImpl, 1000);
  const off = api(json(200, { signup_enabled: false }));

  assert.equal(signupEnabled(ENV, 1000 + SIGNUP_FLAG_TTL_MS - 1, off.fetchImpl), true);
  assert.equal(off.calls.length, 0);

  // stale: still the last answer for this request, and one refresh for any number of callers
  const stale = 1000 + SIGNUP_FLAG_TTL_MS;
  assert.equal(signupEnabled(ENV, stale, off.fetchImpl), true);
  assert.equal(signupEnabled(ENV, stale, off.fetchImpl), true);
  await settle();
  assert.equal(off.calls.length, 1);
  assert.equal(signupEnabled(ENV, stale + 1, off.fetchImpl), false);
  assert.equal(off.calls.length, 1);
});

test('nothing stored (no instrumentation run) reads as off and starts a refresh', async () => {
  delete (globalThis as { __sdvSignup?: unknown }).__sdvSignup;
  const on = api(json(200, { signup_enabled: true }));
  assert.equal(signupEnabled(ENV, 5, on.fetchImpl), false);
  await settle();
  assert.equal(on.calls.length, 1);
  assert.equal(signupEnabled(ENV, 6, on.fetchImpl), true);
});

test('SDV_SIGNUP_ENABLED=0 forces accounts off without asking; other values do nothing', async () => {
  const never = api(json(200, { signup_enabled: true }));
  assert.equal(await refreshSignupFlag({ ...ENV, SDV_SIGNUP_ENABLED: '0' }, never.fetchImpl, 9), false);
  assert.equal(never.calls.length, 0); // no probe at all: nothing for sdv-db's failed-auth budget
  assert.equal(signupKnownOff({ ...ENV, SDV_SIGNUP_ENABLED: '0' }), true);
  await refreshSignupFlag(ENV, api(json(200, { signup_enabled: true })).fetchImpl, 10);
  const spy = api(json(200, { signup_enabled: true }));
  assert.equal(signupEnabled({ ...ENV, SDV_SIGNUP_ENABLED: '0' }, 10 + SIGNUP_FLAG_TTL_MS, spy.fetchImpl), false);
  assert.equal(spy.calls.length, 0);
  assert.equal(signupEnabled({ ...ENV, SDV_SIGNUP_ENABLED: '1' }, 11, spy.fetchImpl), true);
  await refreshSignupFlag(ENV, api(json(200, { signup_enabled: false })).fetchImpl, 12);
  assert.equal(signupEnabled({ ...ENV, SDV_SIGNUP_ENABLED: '1' }, 13, spy.fetchImpl), false);
});

test('googleEnabled: only while accounts are on and sdv-db says it can check Google tokens', async () => {
  for (const [body, want] of [
    [{ signup_enabled: true, google_enabled: true }, true],
    [{ signup_enabled: true, google_enabled: false }, false],
    [{ signup_enabled: true }, false], // an sdv-db without the field
    [{ signup_enabled: false, google_enabled: true }, false],
  ] as const) {
    await refreshSignupFlag(ENV, api(json(200, body)).fetchImpl, 100);
    assert.equal(googleEnabled(ENV, 101), want, JSON.stringify(body));
  }
  // no answer keeps the last one, Google included
  await refreshSignupFlag(ENV, api(json(200, { signup_enabled: true, google_enabled: true })).fetchImpl, 200);
  await refreshSignupFlag(ENV, api(json(503, {})).fetchImpl, 201);
  assert.equal(googleEnabled(ENV, 202), true);
  assert.equal(googleEnabled({ ...ENV, SDV_SIGNUP_ENABLED: '0' }, 202), false);
});

test('the flag is fetched with plain fetch, from under Next.js\'s wrapper (Sentry SPORTSDATAVERSE-WEB-3)', async () => {
  const plain = api(json(200, { signup_enabled: true }));
  // Next's patched fetch keeps the original here; calling the wrapper with no-store
  // while a static page renders at runtime throws "static to dynamic".
  const wrapped = Object.assign(
    (async () => {
      throw new Error('called Next.js\'s fetch');
    }) as unknown as typeof fetch,
    { _nextOriginalFetch: plain.fetchImpl },
  );
  assert.equal(untrackedFetch(wrapped), plain.fetchImpl);
  assert.equal(untrackedFetch(plain.fetchImpl), plain.fetchImpl); // outside Next: fetch itself

  const real = globalThis.fetch;
  globalThis.fetch = wrapped;
  try {
    assert.equal(await refreshSignupFlag(ENV, undefined, 300), true); // the default skips the wrapper
    assert.equal(plain.calls.length, 1);
    signupEnabled(ENV, 300 + SIGNUP_FLAG_TTL_MS); // the background refresh does too
    await settle();
    assert.equal(plain.calls.length, 2);
    googleEnabled(ENV, 300 + 2 * SIGNUP_FLAG_TTL_MS); // and googleEnabled's
    await settle();
    assert.equal(plain.calls.length, 3);
  } finally {
    globalThis.fetch = real;
  }
});
