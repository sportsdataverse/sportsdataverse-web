import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accountPost, authApi, currentSessionVersion, passwordProblem, passwordUser, peekMagicLink, provedAccount, refreshSignupFlag, safeCallback, signupEnabled } from '../lib/accountApi.ts';

const ON = { SDV_API_AUTH_PROXY_KEY: 'proxy-secret', SDV_DATA_API_URL: 'https://api.test' };
const req = (body: unknown) => new Request('https://site.test/api/account/x', { method: 'POST', body: JSON.stringify(body) });

function recorder(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: URL, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status, headers });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

// accounts on, as the Data API would say (test/signupFlag.test.ts covers the flag itself)
before(() => refreshSignupFlag(ON, (async () => Response.json({ signup_enabled: true })) as unknown as typeof fetch));

test('a preview allowlist cannot be inferred from the two registration responses', async () => {
  const env = { ...ON, VERCEL_ENV: 'preview' };
  const attempts: string[] = [];
  const simulatedMail: string[] = [];
  const api: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (new Headers(init?.headers).get('X-SDV-Proxy-Key') !== ON.SDV_API_AUTH_PROXY_KEY)
      throw new Error('Missing preview proof');
    if (path === '/v1/auth/status') return Response.json({ signup_enabled: true, preview: true });
    if (path !== '/v1/auth/register') throw new Error('Unexpected route');
    const { email } = JSON.parse(String(init?.body));
    attempts.push(email);
    const allowed = email === 'inside@example.test';
    if (allowed) simulatedMail.push(email);
    return Response.json({ allowed, email }, { status: 202 });
  };
  assert.equal(await refreshSignupFlag(env, api), true);
  const results = [];
  for (const email of [' Inside@example.test ', 'outside@example.test']) {
    const response = await accountPost(req({ email }), '/v1/auth/register', ['email'], '192.0.2.4', env, api);
    assert.equal(response.status, 202);
    results.push(await response.text());
  }
  assert.deepEqual(attempts, ['inside@example.test', 'outside@example.test']);
  assert.deepEqual(simulatedMail, ['inside@example.test']);
  assert.equal(results[0], results[1]);
  assert.doesNotMatch(results[0], /allowed|@example/);
});

test('off means 404 before any call', async () => {
  const OFF = { ...ON, SDV_SIGNUP_ENABLED: '0' };
  assert.equal(signupEnabled(OFF), false);
  const { calls, fetchImpl } = recorder(202);
  const res = await accountPost(req({ email: 'a@x.org' }), '/v1/auth/register', ['email'], '1.2.3.4', OFF, fetchImpl);
  assert.equal(res.status, 404);
  assert.equal(calls.length, 0);
});

test('names the visitor to sdv-db with the proxy key, and sends the normalized address', async () => {
  const { calls, fetchImpl } = recorder(202);
  const res = await accountPost(req({ email: ' A@X.org ' }), '/v1/auth/register', ['email'], '1.2.3.4', ON, fetchImpl);
  assert.equal(res.status, 202);
  assert.equal(calls[0].url, 'https://api.test/v1/auth/register');
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(h['X-SDV-Proxy-Key'], 'proxy-secret');
  assert.equal(h['X-SDV-Client-IP'], '1.2.3.4');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { email: 'a@x.org' });
});

test('without the proxy key nothing is sent: 503, not one shared throttle bucket', async () => {
  const { calls, fetchImpl } = recorder(202);
  await assert.rejects(authApi({ path: '/v1/auth/login', body: {}, clientIp: '1.2.3.4' }, { ...ON, SDV_API_AUTH_PROXY_KEY: '' }, fetchImpl));
  await assert.rejects(authApi({ path: '/v1/auth/login', body: {}, clientIp: '1.2.3.4' }, { ...ON, SDV_DATA_API_URL: 'http://api.test' }, fetchImpl));
  const res = await accountPost(req({ email: 'a@x.org' }), '/v1/auth/register', ['email'], '1.2.3.4', { ...ON, SDV_API_AUTH_PROXY_KEY: undefined }, fetchImpl);
  assert.equal(res.status, 503);
  assert.equal(calls.length, 0);
});

test('every sdv-db failure becomes our fixed text, never its body', async () => {
  for (const [status, ours] of [[400, 400], [404, 404], [422, 422], [429, 429], [500, 503], [502, 503], [503, 503]] as const) {
    const { fetchImpl } = recorder(status, { detail: 'secret detail ann@x.org' }, { 'retry-after': '60' });
    const res = await accountPost(req({ token: 't'.repeat(43), password: 'p'.repeat(12) }), '/v1/auth/verify-email', ['token', 'password'], '1.2.3.4', ON, fetchImpl);
    assert.equal(res.status, ours);
    const text = await res.text();
    assert.ok(!text.includes('secret') && !text.includes('ann@'), text);
    if (status === 429) assert.equal(res.headers.get('retry-after'), '60');
  }
});

test('a verified address comes back so the page can sign in; bad input never reaches sdv-db', async () => {
  const { calls, fetchImpl } = recorder(200, { owner: 'email:a@x.org', email: 'a@x.org', password_changed_at: 'x' });
  const ok = await accountPost(req({ token: 't'.repeat(43), password: 'p'.repeat(12) }), '/v1/auth/verify-email', ['token', 'password'], '1.2.3.4', ON, fetchImpl);
  assert.deepEqual(await ok.json(), { ok: true, email: 'a@x.org' });
  for (const body of [{ token: 'short', password: 'p'.repeat(12) }, { token: 't'.repeat(43), password: 'short' }, { token: 't'.repeat(43) }, null]) {
    const res = await accountPost(req(body), '/v1/auth/verify-email', ['token', 'password'], '1.2.3.4', ON, fetchImpl);
    assert.ok(res.status === 400 || res.status === 422, String(res.status));
  }
  assert.equal(calls.length, 1);
});

test('password length is counted like sdv-db: code points after NFKC', () => {
  assert.equal(passwordProblem('a'.repeat(11)), 'Use at least 12 characters.');
  assert.equal(passwordProblem('a'.repeat(12)), null);
  assert.equal(passwordProblem('😀'.repeat(12)), null); // 12 code points, 24 UTF-16 units
  assert.equal(passwordProblem('a'.repeat(257)), 'Use at most 256 characters.');
  assert.equal(passwordProblem(undefined), 'Enter a password.');
  assert.equal(passwordProblem(' '.repeat(12)), 'Enter a password.');
});

test('callbackUrl stays on this site', () => {
  assert.equal(safeCallback('/account?x=1'), '/account?x=1');
  for (const bad of ['//evil.test', '/\\evil.test', 'https://evil.test', 'javascript:alert(1)', '/a\nb', undefined, '']) {
    assert.equal(safeCallback(bad), '/', String(bad));
  }
});

test('a magic link is minted by sdv-db, with the visitor named, like register (sdv-db#330)', async () => {
  const { calls, fetchImpl } = recorder(202);
  const res = await accountPost(req({ email: ' A@X.org ' }), '/v1/auth/magic-link', ['email'], '1.2.3.4', ON, fetchImpl);
  assert.equal(res.status, 202);
  assert.equal(calls[0].url, 'https://api.test/v1/auth/magic-link');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { email: 'a@x.org' });
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(h['X-SDV-Proxy-Key'], 'proxy-secret');
  assert.equal(h['X-SDV-Client-IP'], '1.2.3.4');
});

test('provedAccount: sdv-db checks the proof and names the owner; the site never supplies one', async () => {
  const ok = recorder(200, { owner: 'email:a@gmail.com', email: 'a@gmail.com', tier: 'free' });
  assert.deepEqual(await provedAccount({ google_id_token: 'eyJ.x.y' }, '203.0.113.9', ON, ok.fetchImpl), { owner: 'email:a@gmail.com', email: 'a@gmail.com', sessionVersion: 0 });
  const v = recorder(200, { owner: 'email:a@gmail.com', email: 'a@gmail.com', session_version: 4 });
  assert.equal((await provedAccount({ magic_token: 't'.repeat(43) }, undefined, ON, v.fetchImpl) as { sessionVersion: number }).sessionVersion, 4);
  assert.equal(ok.calls[0].url, 'https://api.test/v1/auth/account');
  assert.deepEqual(JSON.parse(String(ok.calls[0].init.body)), { google_id_token: 'eyJ.x.y' });
  const h = ok.calls[0].init.headers as Record<string, string>;
  assert.equal(h['X-SDV-Proxy-Key'], 'proxy-secret');
  assert.equal(h['X-SDV-Client-IP'], '203.0.113.9'); // the visitor, for the sign-in log
  assert.equal((v.calls[0].init.headers as Record<string, string>)['X-SDV-Client-IP'], undefined);

  const cases: [Response | Error, string][] = [
    [new Response('{}', { status: 400 }), 'refused'], // a used or invalid link, a bad token
    [new Response('{}', { status: 403 }), 'refused'], // an address that cannot sign in
    [new Response('{}', { status: 429 }), 'rate_limited'],
    [new Response('{}', { status: 503 }), 'unavailable'], // Google not configured, its keys unreachable
    [new Response(JSON.stringify({ owner: 'gh:octocat', email: 'x' }), { status: 200 }), 'unavailable'], // never a non-email owner
    [new Response(JSON.stringify({ owner: 'email:a@x.org' }), { status: 200 }), 'unavailable'], // SiteAccountOut has email
    [new Error('down'), 'unavailable'],
  ];
  for (const [answer, want] of cases) {
    const fetchImpl = (async () => {
      if (answer instanceof Error) throw answer;
      return answer;
    }) as unknown as typeof fetch;
    assert.equal(await provedAccount({ magic_token: 't'.repeat(43) }, undefined, ON, fetchImpl), want);
  }
});

test('peekMagicLink: the address a live link opens; invalid only when sdv-db says so; a bad token never reaches sdv-db', async () => {
  const ok = recorder(200, { email: 'a@x.org' });
  assert.deepEqual(await peekMagicLink('t'.repeat(43), ON, ok.fetchImpl), { email: 'a@x.org' });
  assert.equal(ok.calls[0].url, 'https://api.test/v1/auth/magic-link/peek');
  assert.deepEqual(JSON.parse(String(ok.calls[0].init.body)), { token: 't'.repeat(43) });
  assert.deepEqual(await peekMagicLink('t'.repeat(43), ON, recorder(400, { detail: 'invalid' }).fetchImpl), { problem: 'invalid' });
  // busy or down: the link may be fine, so never "invalid"
  for (const status of [429, 502, 503]) {
    assert.deepEqual(await peekMagicLink('t'.repeat(43), ON, recorder(status).fetchImpl), { problem: 'unavailable' }, String(status));
  }
  const down = (async () => {
    throw new TypeError('fetch failed');
  }) as unknown as typeof fetch;
  assert.deepEqual(await peekMagicLink('t'.repeat(43), ON, down), { problem: 'unavailable' });
  const none = recorder(200, { email: 'a@x.org' });
  for (const bad of [undefined, 'short', 't'.repeat(201), 42]) {
    assert.deepEqual(await peekMagicLink(bad, ON, none.fetchImpl), { problem: 'invalid' });
  }
  assert.equal(none.calls.length, 0);
});

test('a 422 on a form without a password is about the address (magic link, register, reset)', async () => {
  for (const path of ['/v1/auth/magic-link', '/v1/auth/register', '/v1/auth/password-reset'] as const) {
    const { fetchImpl } = recorder(422, { detail: 'blocked domain' });
    const res = await accountPost(req({ email: 'a@x.org' }), path, ['email'], '1.2.3.4', ON, fetchImpl);
    assert.equal(res.status, 422);
    assert.match((await res.json()).message, /email address/);
  }
  const { fetchImpl } = recorder(422, {});
  const res = await accountPost(req({ token: 't'.repeat(43), password: 'p'.repeat(12) }), '/v1/auth/verify-email', ['token', 'password'], '1.2.3.4', ON, fetchImpl);
  assert.match((await res.json()).message, /password/);
});

test('currentSessionVersion: a number, "gone", "absent" or "unknown"; a refused check is logged', async (t) => {
  const warned: string[] = [];
  t.mock.method(console, 'warn', (m: string) => warned.push(m));
  const ok = recorder(200, { session_version: 7 });
  assert.equal(await currentSessionVersion('email:a@x.org', ON, ok.fetchImpl), 7);
  assert.equal(ok.calls[0].url, 'https://api.test/v1/me/session');
  const h = ok.calls[0].init.headers as Record<string, string>;
  assert.equal(h['X-SDV-Owner'], 'email:a@x.org');
  assert.equal(h['X-SDV-Proxy-Key'], 'proxy-secret');
  assert.ok(ok.calls[0].init.signal); // bounded: it runs in the jwt callback
  for (const [status, body, want, logged] of [
    [403, { detail: { error: 'no_self_serve_account' } }, 'gone', false],
    [404, { detail: 'Not Found' }, 'absent', false], // an sdv-db without the route, or signup off
    [401, { detail: { error: 'no_self_serve_account' } }, 'unknown', true], // only sdv-db's coded 403 is "gone"
    [403, { detail: { error: 'address_not_proved' } }, 'unknown', true],
    [401, { detail: 'bad proxy key' }, 'unknown', true],
    [429, {}, 'unknown', false],
    [503, {}, 'unknown', false],
    [200, { session_version: -1 }, 'unknown', false],
    [200, { session_version: '7' }, 'unknown', false],
  ] as const) {
    warned.length = 0;
    assert.equal(await currentSessionVersion('email:a@x.org', ON, recorder(status, body).fetchImpl), want, `${status}`);
    assert.equal(warned.length, logged ? 1 : 0, `${status} logged`);
  }
  const down = (async () => {
    throw new Error('down');
  }) as unknown as typeof fetch;
  assert.equal(await currentSessionVersion('email:a@x.org', ON, down), 'unknown');
  assert.equal(await currentSessionVersion('email:a@x.org', {}, ok.fetchImpl), 'unknown'); // not configured
});

test('passwordUser: an email owner with its session version; anything else is not a user', () => {
  assert.deepEqual(passwordUser({ owner: 'email:a@x.org', email: 'a@x.org', session_version: 3 }), {
    id: 'email:a@x.org',
    email: 'a@x.org',
    sessionVersion: 3,
  });
  assert.equal(passwordUser({ owner: 'email:a@x.org', email: 'a@x.org' })?.sessionVersion, undefined); // an sdv-db without versions
  for (const bad of [null, {}, { owner: 'gh:x', email: 'x' }, { owner: 'email:a@x.org' }]) assert.equal(passwordUser(bad), null);
});

test('ownerApi passes the browser address only when given one', async () => {
  const r = recorder(200, {});
  const { ownerApi } = await import('../lib/accountApi.ts');
  await ownerApi({ method: 'GET', path: '/v1/me/usage', owner: 'email:a@x.org', clientIp: '1.2.3.4' }, ON, r.fetchImpl);
  await ownerApi({ method: 'GET', path: '/v1/me/usage', owner: 'email:a@x.org' }, ON, r.fetchImpl);
  assert.equal((r.calls[0].init.headers as Record<string, string>)['X-SDV-Client-IP'], '1.2.3.4');
  assert.equal((r.calls[1].init.headers as Record<string, string>)['X-SDV-Client-IP'], undefined);
});

test('reportSignIn: one best-effort row for sdv-db, the browser named; never throws', async () => {
  const { reportSignIn } = await import('../lib/accountApi.ts');
  const r = recorder(200, { recorded: true });
  await reportSignIn({ owner: 'gh:octo', method: 'github', ok: true }, '1.2.3.4', ON, r.fetchImpl);
  assert.equal(r.calls[0].url, 'https://api.test/v1/auth/signin-event');
  const headers = r.calls[0].init.headers as Record<string, string>;
  assert.equal(headers['X-SDV-Proxy-Key'], 'proxy-secret');
  assert.equal(headers['X-SDV-Client-IP'], '1.2.3.4');
  assert.deepEqual(JSON.parse(String(r.calls[0].init.body)), { owner: 'gh:octo', method: 'github', ok: true });
  const down = (async () => {
    throw new Error('down');
  }) as unknown as typeof fetch;
  await reportSignIn({ owner: 'gh:octo', method: 'github', ok: true }, undefined, ON, r.fetchImpl);
  assert.equal((r.calls[1].init.headers as Record<string, string>)['X-SDV-Client-IP'], undefined); // no browser, no network
  // lib/auth.ts wires it: a GitHub sign-in is reported after the response, and the customer
  // sign-ins carry the visitor's address for the same log
  const auth = readFileSync('lib/auth.ts', 'utf8');
  assert.match(auth, /after\(\(\) => reportSignIn\(\{ owner: `gh:\$\{login\.toLowerCase\(\)\}`, method: "github", ok: true \}, ip\)\);/);
  assert.match(auth, /await logGitHubSignIn\(login\);/);
  assert.match(auth, /provedAccount\(proof, clientIp\(request\)\)/);
  assert.match(auth, /provedAccount\(proof, ip\)/);
  await reportSignIn({ owner: 'gh:octo', method: 'github', ok: true }, undefined, ON, down); // the API down
  await reportSignIn({ owner: 'gh:octo', method: 'github', ok: true }, undefined, {}, r.fetchImpl); // not configured
  assert.equal(r.calls.length, 2);
});

test('signup accepts aliases and returns safe, actionable retry and denial messages', async () => {
  const email = 'reader+stats@dept.relay.example';
  for (const status of [422, 429, 202]) {
    const { calls, fetchImpl } = recorder(status, { detail: 'internal screening result', email }, { 'retry-after': '30' });
    const res = await accountPost(req({ email }), '/v1/auth/register', ['email'], '192.0.2.1', ON, fetchImpl);
    assert.equal(calls.length, 1);
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), { email });
    assert.equal(res.status, status);
    const reply = await res.json();
    assert.equal(reply.ok, status === 202);
    assert.doesNotMatch(reply.message, /internal screening|relay\.example|password/i);
    if (status === 422) assert.match(reply.message, /email address/i);
    if (status === 429) {
      assert.match(reply.message, /try again/i);
      assert.equal(res.headers.get('retry-after'), '30');
    }
    if (status === 202) assert.match(reply.message, /if this address can receive mail/i);
  }
});
