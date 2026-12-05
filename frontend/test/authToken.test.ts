import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleSignIn, keepCustomer, magicSignIn, sessionFields, stampSignIn, type AuthToken } from '../lib/authToken.ts';

test('a customer sign-in stops before the GitHub path and its session has no member fields', () => {
  for (const provider of ['google', 'password', 'magic-link']) {
    const token: AuthToken = {};
    // Google's owner is the one sdv-db named (the signIn callback sets sdvOwner); the others come as user.id
    const account = provider === 'google' ? { provider, sdvOwner: 'email:a@x.org' } : { provider };
    // Google's user.id is Google's own subject, never an owner: only sdvOwner can make this pass
    const user = provider === 'google' ? { id: '108234', email: 'A@x.org' } : { id: 'email:a@x.org', email: 'A@x.org' };
    assert.equal(stampSignIn(token, account, user), true);
    assert.equal(token.owner, 'email:a@x.org');
    // even a token that somehow holds member fields gives a customer none of them
    Object.assign(token, { login: 'octocat', isOrgMember: true, isContributor: true, role: 'admin' });
    assert.deepEqual(sessionFields(token), {
      provider, owner: 'email:a@x.org', login: undefined, isOrgMember: false, isContributor: false, role: null,
    });
    // later requests (no `account`) stay on the customer path
    assert.equal(stampSignIn(token, undefined, undefined), true);
  }
});

test('GitHub tokens, old ones without provider included, keep the member path', () => {
  const fresh: AuthToken = {};
  assert.equal(stampSignIn(fresh, { provider: 'github' }, { id: '1' }), false);
  assert.equal(fresh.provider, 'github');
  const old: AuthToken = { login: 'octocat', isOrgMember: true, role: 'admin' };
  assert.equal(stampSignIn(old, undefined, undefined), false);
  assert.deepEqual(sessionFields(old), {
    provider: 'github', owner: 'gh:octocat', login: 'octocat', isOrgMember: true, isContributor: false, role: 'admin',
  });
  // sdv-db stores GitHub owners lowercased
  assert.equal(sessionFields({ provider: 'github', login: 'OctoCat' }).owner, 'gh:octocat');
});

test('a Google owner comes from sdv-db, never from the profile', () => {
  // no sdv-db answer: no owner, whatever address the profile claims
  const bare: AuthToken = {};
  assert.equal(stampSignIn(bare, { provider: 'google' }, { id: '123', email: 'victim@x.org' }), true);
  assert.equal(bare.owner, undefined);
  // sdv-db's owner wins over a different profile address
  const named: AuthToken = {};
  stampSignIn(named, { provider: 'google', sdvOwner: 'email:a@gmail.com' }, { id: '123', email: 'victim@x.org' });
  assert.equal(named.owner, 'email:a@gmail.com');
  // only an email: owner is taken
  const odd: AuthToken = {};
  stampSignIn(odd, { provider: 'google', sdvOwner: 'gh:octocat' }, undefined);
  assert.equal(odd.owner, undefined);
});

test("googleSignIn hands sdv-db's owner and address to the jwt callback on the same account object", async () => {
  const sent: unknown[] = [];
  const account: { provider: string; id_token?: unknown; sdvOwner?: string; sdvEmail?: string } = { provider: 'google', id_token: 'eyJ.a.b' };
  const ok = await googleSignIn(account, async (proof) => {
    sent.push(proof);
    return { owner: 'email:ann@gmail.com', email: 'ann@gmail.com' };
  });
  assert.equal(ok, true);
  assert.deepEqual(sent, [{ google_id_token: 'eyJ.a.b' }]);
  // what @auth/core then does: jwt gets this same account
  const token: AuthToken = { email: 'Ann@Gmail.com' }; // the profile's form, from the default token
  assert.equal(stampSignIn(token, account, { id: '108234', email: 'Ann@Gmail.com' }), true);
  assert.equal(token.owner, 'email:ann@gmail.com');
  assert.equal(token.email, 'ann@gmail.com');
});

test('googleSignIn refuses without a token or on a refusal, and sends trouble to /signin', async () => {
  let calls = 0;
  const never = async () => {
    calls += 1;
    return 'unavailable' as const;
  };
  assert.equal(await googleSignIn({}, never), false); // no id_token: sdv-db is never asked
  assert.equal(calls, 0);
  for (const [answer, want] of [
    ['refused', false],
    ['rate_limited', '/signin?error=rate_limited'],
    ['unavailable', '/signin?error=unavailable'],
  ] as const) {
    const account: { id_token: string; sdvOwner?: string } = { id_token: 't' };
    assert.equal(await googleSignIn(account, async () => answer), want);
    assert.equal(account.sdvOwner, undefined);
  }
});

test('keepCustomer: a customer token without an email: owner never becomes a session', () => {
  // a Google sign-in whose sdv-db owner never reached the jwt callback (e.g. Auth.js copied account)
  const lost: AuthToken = {};
  stampSignIn(lost, { provider: 'google' }, { id: '108234', email: 'ann@gmail.com' });
  assert.equal(keepCustomer(lost, true), false);
  const ok: AuthToken = {};
  stampSignIn(ok, { provider: 'google', sdvOwner: 'email:ann@gmail.com' }, undefined);
  assert.equal(keepCustomer(ok, true), true);
  assert.equal(keepCustomer(ok, false), false); // accounts known off: the session ends
  assert.equal(keepCustomer({ owner: 'gh:octocat' }, true), false);
});

test('magicSignIn: sdv-db names the user; refused is null; trouble is a code to throw', async () => {
  const sent: unknown[] = [];
  const t = 't'.repeat(43);
  assert.deepEqual(
    await magicSignIn(t, async (p) => {
      sent.push(p);
      return { owner: 'email:a@x.org', email: 'a@x.org' };
    }),
    { id: 'email:a@x.org', email: 'a@x.org' }
  );
  assert.deepEqual(sent, [{ magic_token: t }]);
  assert.equal(await magicSignIn(t, async () => 'refused'), null);
  assert.equal(await magicSignIn(t, async () => 'rate_limited'), 'rate_limited');
  assert.equal(await magicSignIn(t, async () => 'unavailable'), 'unavailable');
  let asked = 0;
  for (const bad of [undefined, 42, 'short', 't'.repeat(201)]) {
    assert.equal(
      await magicSignIn(bad, async () => {
        asked += 1;
        return 'refused';
      }),
      null
    );
  }
  assert.equal(asked, 0); // a malformed token never reaches sdv-db
});
