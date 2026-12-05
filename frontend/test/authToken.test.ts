import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionFields, stampSignIn, type AuthToken } from '../lib/authToken.ts';

test('a customer sign-in stops before the GitHub path and its session has no member fields', () => {
  for (const provider of ['google', 'password', 'magic-link']) {
    const token: AuthToken = {};
    // Google's owner is the one sdv-db named (the signIn callback sets sdvOwner); the others come as user.id
    const account = provider === 'google' ? { provider, sdvOwner: 'email:a@x.org' } : { provider };
    assert.equal(stampSignIn(token, account, { id: 'email:a@x.org', email: 'A@x.org' }), true);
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
