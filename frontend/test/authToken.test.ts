import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SESSION_CHECK_MS, SESSION_GRACE_MS, customerSessionGood, googleSignIn, keepCustomer, magicSignIn, sessionCurrent, sessionFields, stampSignIn, type AuthToken } from '../lib/authToken.ts';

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
  const account: { provider: string; id_token?: unknown; sdvOwner?: string; sdvEmail?: string; sdvSessionVersion?: number } = {
    provider: 'google',
    id_token: 'eyJ.a.b',
  };
  const ok = await googleSignIn(account, async (proof) => {
    sent.push(proof);
    return { owner: 'email:ann@gmail.com', email: 'ann@gmail.com', sessionVersion: 6 };
  });
  assert.equal(ok, true);
  assert.deepEqual(sent, [{ google_id_token: 'eyJ.a.b' }]);
  // what @auth/core then does: jwt gets this same account
  const token: AuthToken = { email: 'Ann@Gmail.com' }; // the profile's form, from the default token
  assert.equal(stampSignIn(token, account, { id: '108234', email: 'Ann@Gmail.com' }), true);
  assert.equal(token.owner, 'email:ann@gmail.com');
  assert.equal(token.email, 'ann@gmail.com');
  assert.equal(token.sessionVersion, 6); // sdv-db's version reaches the token, not a default 0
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
      return { owner: 'email:a@x.org', email: 'a@x.org', sessionVersion: 4 };
    }),
    { id: 'email:a@x.org', email: 'a@x.org', sessionVersion: 4 }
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

test('a sign-in stamps the session version sdv-db answered, from whichever provider', () => {
  const pw: AuthToken = {};
  stampSignIn(pw, { provider: 'password' }, { id: 'email:a@x.org', sessionVersion: 3 }, 1000);
  assert.deepEqual([pw.sessionVersion, pw.sessionCheckedAt], [3, 1000]);
  const g: AuthToken = {};
  stampSignIn(g, { provider: 'google', sdvOwner: 'email:a@x.org', sdvSessionVersion: 2 }, { id: '108', sessionVersion: 99 }, 1000);
  assert.equal(g.sessionVersion, 2); // Google's user object is never trusted for it
  for (const bad of [undefined, -1, 1.5, '4', NaN]) {
    const t: AuthToken = {};
    stampSignIn(t, { provider: 'magic-link' }, { id: 'email:a@x.org', sessionVersion: bad }, 1000);
    assert.equal(t.sessionVersion, 0);
  }
  // later requests keep the stamp
  stampSignIn(pw, undefined, undefined, 5000);
  assert.deepEqual([pw.sessionVersion, pw.sessionCheckedAt], [3, 1000]);
});

test('sessionCurrent: a newer version or a deleted account ends it; asks at most once a period', async () => {
  let asked = 0;
  const reader = (v: number | 'gone' | 'absent' | 'unknown') => async () => {
    asked += 1;
    return v;
  };
  const t: AuthToken = { sessionVersion: 2, sessionCheckedAt: 0, sessionConfirmedAt: 0 };
  assert.equal(await sessionCurrent(t, reader(5), SESSION_CHECK_MS - 1), true); // inside the period: not asked
  assert.equal(asked, 0);
  assert.equal(await sessionCurrent(t, reader(2), SESSION_CHECK_MS), true);
  assert.deepEqual([asked, t.sessionCheckedAt, t.sessionConfirmedAt], [1, SESSION_CHECK_MS, SESSION_CHECK_MS]);
  assert.equal(await sessionCurrent({ sessionVersion: 3 }, reader(1), 0), true); // older than the stamp: fine
  assert.equal(await sessionCurrent(t, reader(3), 3 * SESSION_CHECK_MS), false);
  assert.equal(await sessionCurrent({ sessionVersion: 0 }, reader('gone'), 0), false); // account deleted
  assert.equal(await sessionCurrent({ sessionVersion: 0, sessionConfirmedAt: -SESSION_GRACE_MS * 9 }, reader('absent'), 0), true); // sdv-db without the check
  // a token from before versions (no stamp) is version 0: any bump ends it
  assert.equal(await sessionCurrent({}, reader(1), 0), false);
  assert.equal(await sessionCurrent({}, reader(0), 0), true);
  // a check time in the future (clock moved back) is asked again, not trusted
  assert.equal(await sessionCurrent({ sessionVersion: 0, sessionCheckedAt: 10 * SESSION_CHECK_MS }, reader(1), 0), false);
});

test('sessionCurrent: "unknown" keeps a session only for the grace period after the last answer', async () => {
  const unknown = async () => 'unknown' as const;
  const t: AuthToken = { sessionVersion: 0, sessionCheckedAt: 0, sessionConfirmedAt: 0 };
  assert.equal(await sessionCurrent(t, unknown, SESSION_GRACE_MS - 1), true);
  assert.equal(t.sessionConfirmedAt, 0); // an unknown answer confirms nothing
  assert.equal(await sessionCurrent(t, unknown, SESSION_GRACE_MS + SESSION_CHECK_MS), false);
  assert.equal(await sessionCurrent({ sessionVersion: 0, sessionConfirmedAt: 0 }, async () => { throw new Error('down'); }, SESSION_GRACE_MS), false);
  // the boundary: exactly the grace after the last answer is over
  assert.equal(await sessionCurrent({ sessionVersion: 0, sessionConfirmedAt: 0 }, unknown, SESSION_GRACE_MS), false);
  // a token with no answer on record has no grace, and gains none from asking again
  const old: AuthToken = { sessionVersion: 0 };
  assert.equal(await sessionCurrent(old, unknown, 5), false);
  assert.equal(old.sessionConfirmedAt, undefined);
  // a clock that went back: the grace counts from now, and nothing is rewritten
  const ahead: AuthToken = { sessionVersion: 0, sessionConfirmedAt: 10 * SESSION_GRACE_MS };
  assert.equal(await sessionCurrent(ahead, unknown, 0), true);
  assert.equal(ahead.sessionConfirmedAt, 10 * SESSION_GRACE_MS);
});

test('sessionCurrent: "absent" confirms like an answer, until the token has seen a version', async () => {
  const absent = async () => 'absent' as const;
  const t: AuthToken = { sessionVersion: 0, sessionConfirmedAt: 0 };
  assert.equal(await sessionCurrent(t, absent, SESSION_GRACE_MS * 2), true);
  assert.equal(t.sessionConfirmedAt, SESSION_GRACE_MS * 2); // an old sdv-db is an answer
  assert.equal(await sessionCurrent(t, async () => 0, SESSION_GRACE_MS * 3), true);
  assert.equal(t.sessionVersioned, true);
  // a 404 after a version is "unknown": kept through the grace, then ended
  assert.equal(await sessionCurrent(t, absent, SESSION_GRACE_MS * 3 + SESSION_CHECK_MS), true);
  assert.equal(t.sessionConfirmedAt, SESSION_GRACE_MS * 3); // not refreshed
  assert.equal(await sessionCurrent(t, absent, SESSION_GRACE_MS * 4), false);
});

test('the jwt decision: a fresh sign-in is never second-guessed; later requests are checked', async () => {
  let asked = 0;
  const newer = async () => {
    asked += 1;
    return 9;
  };
  assert.equal(await customerSessionGood({ sessionVersion: 1 }, { provider: 'password' }, newer, 0), true);
  assert.equal(asked, 0);
  assert.equal(await customerSessionGood({ sessionVersion: 1 }, undefined, newer, 0), false);
  assert.equal(asked, 1);
});

test('sign-in marks a token versioned only when sdv-db named a version', () => {
  const pw: AuthToken = {};
  stampSignIn(pw, { provider: 'password' }, { id: 'email:a@x.org', sessionVersion: 3 }, 7);
  assert.deepEqual([pw.sessionVersion, pw.sessionVersioned, pw.sessionCheckedAt, pw.sessionConfirmedAt], [3, true, 7, 7]);
  const google: AuthToken = {};
  stampSignIn(google, { provider: 'google', sdvOwner: 'email:a@x.org', sdvSessionVersion: 0 }, { id: '1' });
  assert.equal(google.sessionVersioned, true);
  for (const v of [undefined, -1, 1.5, '3']) {
    const old: AuthToken = {};
    stampSignIn(old, { provider: 'magic-link' }, { id: 'email:a@x.org', sessionVersion: v });
    assert.deepEqual([old.sessionVersion, old.sessionVersioned], [0, false], String(v));
  }
  // versioned at sign-in: a 404 on the very first check is already "unknown", not an old sdv-db
  const t: AuthToken = {};
  stampSignIn(t, { provider: 'password' }, { id: 'email:a@x.org', sessionVersion: 3 }, 0);
  assert.equal(t.sessionVersioned, true);
});

test('sessionCurrent: the grace runs out between checks too', async () => {
  const unknown = async () => 'unknown' as const;
  const t: AuthToken = { sessionVersion: 0, sessionCheckedAt: 0, sessionConfirmedAt: 0 };
  assert.equal(await sessionCurrent(t, unknown, SESSION_GRACE_MS - 1), true); // asked: kept
  let asked = 0;
  const counting = async () => {
    asked += 1;
    return 'unknown' as const;
  };
  // inside the check period, not asked again, but the grace has ended
  assert.equal(await sessionCurrent(t, counting, SESSION_GRACE_MS), false);
  assert.equal(asked, 0);
  // a recent confirmed answer keeps the usual throttle
  assert.equal(await sessionCurrent({ sessionVersion: 0, sessionCheckedAt: 100, sessionConfirmedAt: 100 }, counting, 101), true);
  assert.equal(asked, 0);
});
