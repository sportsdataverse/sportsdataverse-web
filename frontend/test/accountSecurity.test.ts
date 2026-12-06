import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { KeysDeps } from '../lib/accountKeys.ts';
import { securityPost } from '../lib/accountSecurity.ts';

const GOOD = { current_password: 'old password 1', new_password: 'a new password' };

function call(action: 'password' | 'revoke', body: unknown, answer: () => Response | Promise<Response>, over: Partial<KeysDeps> = {}) {
  const sent: unknown[][] = [];
  const deps: KeysDeps = {
    enabled: true,
    owner: async () => 'email:a@x.org',
    limited: async () => null,
    send: async (...c) => {
      sent.push(c);
      return answer();
    },
    ...over,
  };
  const req = new Request('https://site.test/api/account/x', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { sent, res: securityPost(req, action, deps) };
}

test('off, signed out, limited or a bad body never reach sdv-db', async () => {
  const slow = Response.json({ ok: false }, { status: 429 });
  for (const [action, body, over, status] of [
    ['password', GOOD, { enabled: false }, 404],
    ['revoke', {}, { enabled: false }, 404],
    ['password', GOOD, { owner: async () => undefined }, 401],
    ['revoke', {}, { owner: async () => undefined }, 401],
    ['password', GOOD, { limited: async () => slow }, 429],
    ['password', '{', {}, 400],
    ['password', [], {}, 400],
    ['password', { new_password: 'a new password' }, {}, 422],
    ['password', { current_password: 'x', new_password: 'short' }, {}, 422],
    ['password', { current_password: 'x', new_password: 7 }, {}, 422],
    // a GitHub session is not versioned: these would promise what they can't do
    ['password', GOOD, { owner: async () => 'gh:octocat' }, 404],
    ['revoke', {}, { owner: async () => 'gh:octocat' }, 404],
  ] as const) {
    const { sent, res } = call(action, body, () => Response.json({}), over);
    assert.equal((await res).status, status, `${action} ${JSON.stringify(body)}`);
    assert.equal(sent.length, 0);
  }
});

test('a good change and a revoke go to the owner-scoped routes', async () => {
  const pw = call('password', { ...GOOD, extra: 'dropped' }, () => Response.json({ session_version: 2 }));
  assert.deepEqual(await (await pw.res).json(), { ok: true });
  assert.deepEqual(pw.sent, [['email:a@x.org', 'POST', '/v1/me/password', GOOD]]);
  // revoke reads no body: a junk one is not an error
  const rv = call('revoke', '{', () => Response.json({ session_version: 3 }));
  assert.equal((await rv.res).status, 200);
  assert.deepEqual(rv.sent, [['email:a@x.org', 'POST', '/v1/me/sessions/revoke']]);
});

test("sdv-db's refusals become our own text", async () => {
  const detail = (status: number, d: unknown, headers: Record<string, string> = {}) => () => Response.json({ detail: d }, { status, headers });
  for (const [action, answer, status, says] of [
    ['password', detail(403, { error: 'wrong_password', message: 'the current password is wrong' }), 403, "That isn't your current password."],
    ['password', detail(403, 'the site proxy is not enabled'), 503, 'Try again later'], // a plain-string 403 is not a wrong password
    ['password', detail(403, { error: 'address_not_proved' }), 401, 'Sign in again'],
    ['revoke', detail(403, { error: 'address_not_proved' }), 401, 'Sign in again'],
    ['password', detail(409, { error: 'no_password', message: 'x' }), 409, 'has no password'],
    ['password', detail(409, { error: 'password_changed', message: 'x' }), 409, 'changed meanwhile'],
    ['password', detail(422, 'password must be at least 12 characters'), 422, '12 to 256'],
    ['password', detail(404, 'Not Found'), 503, 'Try again later'], // sdv-db not deployed yet
    ['revoke', detail(403, 'forbidden'), 503, 'Try again later'], // a plain 403 means nothing for revoke
    ['revoke', detail(500, 'boom'), 503, 'Try again later'],
    ['password', () => Promise.reject(new Error('down')), 503, 'may have gone through'], // no answer: it may have landed
  ] as const) {
    const res = await call(action, GOOD, answer).res;
    assert.equal(res.status, status, `${action} ${status} ${says}`);
    const body = (await res.json()) as { ok: boolean; message: string };
    assert.equal(body.ok, false);
    assert.ok(body.message.includes(says), body.message);
    assert.ok(!body.message.includes('the current password is wrong')); // never sdv-db's words
  }
  const slow = await call('password', GOOD, detail(429, 'too many', { 'Retry-After': '120' })).res;
  assert.deepEqual([slow.status, slow.headers.get('retry-after')], [429, '120']);
  const odd = await call('password', GOOD, detail(429, 'too many', { 'Retry-After': 'soon' })).res;
  assert.equal(odd.headers.get('retry-after'), null);
});

test('only the coded 403 is a wrong password; a proxy, WAF or odd 403 is not', async () => {
  for (const answer of [
    () => new Response('<html>Forbidden</html>', { status: 403 }),
    () => new Response('', { status: 403 }),
    () => Response.json({ detail: { error: 'something_else' } }, { status: 403 }),
  ]) {
    const res = await call('password', GOOD, answer).res;
    assert.equal(res.status, 503);
  }
  // an over-long current password is refused before it reaches sdv-db's hash
  const { sent, res } = call('password', { ...GOOD, current_password: 'x'.repeat(1025) }, () => Response.json({}));
  assert.equal((await res).status, 403);
  assert.equal(sent.length, 0);
});
