import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { KeysDeps } from '../lib/accountKeys.ts';
import { deletePost, exportGet, loadProfile, profilePost } from '../lib/accountData.ts';

function deps(answer: () => Response | Promise<Response>, over: Partial<KeysDeps> = {}) {
  const sent: unknown[][] = [];
  const d: KeysDeps = {
    enabled: true,
    owner: async () => 'email:a@x.org',
    limited: async () => null,
    send: async (...c) => {
      sent.push(c);
      return answer();
    },
    ...over,
  };
  return { sent, d };
}
const post = (body: unknown) => new Request('https://site.test/api/account/x', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
// every message these handlers may show: our own words, never sdv-db's
const OURS = [
  "Use a name of up to 64 characters, with no control or invisible characters.",
  "Type your account's email address exactly to confirm.",
  "Too many tries. Try again later.",
  "This can't be done right now. Try again later.",
  "This account can't be deleted here. Write to us instead.",
];
const detail = (status: number, d: unknown, headers: Record<string, string> = {}) => () => Response.json({ detail: d }, { status, headers });

test('off, signed out, a GitHub owner or limited never reach sdv-db', async () => {
  const slow = Response.json({ ok: false }, { status: 429 });
  for (const [over, status] of [
    [{ enabled: false }, 404],
    [{ owner: async () => undefined }, 401],
    [{ owner: async () => 'gh:octocat' }, 404],
    [{ limited: async () => slow }, 429],
  ] as const) {
    for (const run of [
      (d: KeysDeps) => profilePost(post({ display_name: 'Ann' }), d),
      (d: KeysDeps) => exportGet(d),
      (d: KeysDeps) => deletePost(post({ confirm_email: 'a@x.org' }), d),
    ]) {
      const { sent, d } = deps(() => Response.json({}), over);
      assert.equal((await run(d)).status, status);
      assert.equal(sent.length, 0);
    }
  }
});

test('profile: the name goes to sdv-db; blank or null clears; a bad body never leaves', async () => {
  const ok = deps(() => Response.json({ display_name: 'Ann Smith' }));
  const res = await profilePost(post({ display_name: '  Ann  Smith ', owner: 'email:b@x.org' }), ok.d);
  assert.deepEqual(await res.json(), { ok: true, display_name: 'Ann Smith' });
  // only the name is sent, and the owner is the session's, never the body's
  assert.deepEqual(ok.sent, [['email:a@x.org', 'POST', '/v1/me/profile', { display_name: '  Ann  Smith ' }]]);
  const clear = deps(() => Response.json({ display_name: null }));
  assert.deepEqual(await (await profilePost(post({}), clear.d)).json(), { ok: true, display_name: null });
  assert.deepEqual(clear.sent[0][3], { display_name: null });
  // a blank name goes as typed: sdv-db clears it
  for (const blank of ['', '   ']) {
    const b = deps(() => Response.json({ display_name: null }));
    await profilePost(post({ display_name: blank }), b.d);
    assert.deepEqual(b.sent[0][3], { display_name: blank });
  }
  for (const [body, status] of [['{', 400], [[], 400], [{ display_name: 7 }, 422], [{ display_name: 'x'.repeat(257) }, 422]] as const) {
    let spent = 0;
    const { sent, d } = deps(() => Response.json({}), { limited: async () => (spent++, null) });
    assert.equal((await profilePost(post(body), d)).status, status, JSON.stringify(body));
    assert.equal(sent.length, 0);
    assert.equal(spent, 0); // a bad body never spends the budget
  }
});

test("profile and delete: sdv-db's refusals become our own text", async () => {
  for (const [run, answer, status, says] of [
    [profilePost, detail(422, 'display name has control or invisible characters'), 422, 'up to 64 characters'],
    [deletePost, detail(403, { error: 'address_not_proved' }), 401, 'Sign in again'],
    [deletePost, detail(429, 'slow down', { 'Retry-After': '30' }), 429, 'Too many'],
    [profilePost, detail(403, { error: 'address_not_proved' }), 401, 'Sign in again'],
    [profilePost, detail(429, 'slow down', { 'Retry-After': '30' }), 429, 'Too many'],
    [profilePost, detail(500, 'boom'), 503, 'Try again later'],
    [deletePost, detail(422, { error: 'confirm_mismatch' }), 422, 'exactly'],
    [deletePost, detail(403, 'only an email account can be deleted here'), 503, 'Try again later'],
    // "no account" is success only on a retry after a lost answer (below): first time, never
    [deletePost, detail(403, { error: 'no_self_serve_account' }), 403, "can't be deleted here"],
    [profilePost, detail(403, { error: 'no_self_serve_account' }), 503, 'Try again later'],
    [deletePost, detail(503, 'payment provider unreachable'), 503, 'Try again later'],
  ] as const) {
    const { d } = deps(answer);
    const body = run === profilePost ? { display_name: 'Ann' } : { confirm_email: 'a@x.org' };
    const res = await run(post(body), d);
    assert.equal(res.status, status);
    const out = (await res.json()) as { message: string };
    assert.ok(out.message.includes(says), out.message);
    if (status !== 401) assert.ok(OURS.includes(out.message), out.message);
    if (status === 429) assert.equal(res.headers.get('retry-after'), '30');
  }
});

test('export: a JSON download, never cached; a refusal is our own text', async () => {
  const data = { profile: { email: 'a@x.org' }, keys: [], invoices: [] };
  const ok = deps(() => Response.json(data));
  const res = await exportGet(ok.d);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition') ?? '', /^attachment; filename="sportsdataverse-account\.json"$/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(await res.json(), data);
  // passed through as sdv-db wrote it, so no number is rounded on the way
  const big = '{"usage":[{"calls":12345678901234567890}]}';
  assert.equal(await (await exportGet(deps(() => new Response(big)).d)).text(), big);
  assert.deepEqual(ok.sent, [['email:a@x.org', 'GET', '/v1/me/export']]);
  for (const [answer, status] of [
    [detail(503, 'payment provider unreachable'), 503],
    [detail(403, { error: 'no_self_serve_account' }), 503],
    [detail(429, 'slow down', { 'Retry-After': '30' }), 429],
    [detail(403, { error: 'address_not_proved' }), 401],
    [() => new Response('not json'), 503],
    [() => Response.json([1]), 503],
    [() => { throw new Error('down'); }, 503],
  ] as const) {
    const r = await exportGet(deps(answer).d);
    assert.equal(r.status, status);
    assert.equal(r.headers.get('content-disposition'), null);
    const out = (await r.json()) as { ok: boolean; message: string };
    assert.equal(out.ok, false);
    if (status !== 401) assert.ok(OURS.includes(out.message), out.message); // never sdv-db's words
    if (status === 429) assert.equal(r.headers.get('retry-after'), '30');
  }
});

test('delete: only the account\'s own address, checked before sdv-db is asked', async () => {
  for (const typed of ['b@x.org', '', 'a@x.org.evil', undefined, 7]) {
    let spent = 0;
    const { sent, d } = deps(() => Response.json({ deleted: true }), { limited: async () => (spent++, null) });
    const res = await deletePost(post({ confirm_email: typed }), d);
    assert.equal(res.status, 422, String(typed));
    assert.equal(sent.length, 0);
    assert.equal(spent, 0); // a slip never spends the budget
  }
  const ok = deps(() => Response.json({ deleted: true, subscriptions_cancelled: 1 }));
  assert.deepEqual(await (await deletePost(post({ confirm_email: '  A@X.org ' }), ok.d)).json(), { ok: true });
  assert.deepEqual(ok.sent, [['email:a@x.org', 'POST', '/v1/me/delete', { confirm_email: 'a@x.org' }]]);
  // no answer: it may have gone through, so the page must not say "try again"
  const down = await deletePost(post({ confirm_email: 'a@x.org' }), deps(() => { throw new Error('down'); }).d);
  assert.equal(down.status, 503);
  const lost = (await down.json()) as { lost: boolean; message: string };
  assert.ok(lost.lost);
  assert.match(lost.message, /may already be deleted/);
  // the retry after that: sdv-db has no account any more, which is what was asked
  const retry = post({ confirm_email: 'a@x.org', after_no_answer: true });
  const gone = deps(detail(403, { error: 'no_self_serve_account' }));
  const res = await deletePost(retry, gone.d);
  assert.deepEqual([res.status, await res.json()], [200, { ok: true }]);
  assert.deepEqual(gone.sent[0][3], { confirm_email: 'a@x.org' }); // the flag stays here
});

test('loadProfile: the fields /account uses, or null', async () => {
  const send = (r: () => Response) => async () => r();
  assert.deepEqual(await loadProfile(send(() => Response.json({ owner: 'email:a@x.org', email: 'a@x.org', display_name: null, has_password: true }))), {
    email: 'a@x.org',
    display_name: null,
    has_password: true,
  });
  assert.equal(await loadProfile(send(() => Response.json({ detail: 'Not Found' }, { status: 404 }))), null);
  assert.equal(await loadProfile(send(() => Response.json({ email: 'a@x.org' }))), null);
  assert.equal(await loadProfile(async () => { throw new Error('down'); }), null);
});
