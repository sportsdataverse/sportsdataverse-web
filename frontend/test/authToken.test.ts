import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleEmailTrusted, sessionFields, stampSignIn, type AuthToken } from '../lib/authToken.ts';

test('a customer sign-in stops before the GitHub path and its session has no member fields', () => {
  for (const provider of ['google', 'password', 'magic-link']) {
    const token: AuthToken = {};
    assert.equal(stampSignIn(token, { provider }, { id: 'email:a@x.org', email: 'A@x.org' }), true);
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

test('Google proves an address only for Gmail or its own Workspace domain', () => {
  assert.equal(googleEmailTrusted({ email: 'a@gmail.com', email_verified: true }), true);
  assert.equal(googleEmailTrusted({ email: 'a@co.org', email_verified: true, hd: 'co.org' }), true);
  assert.equal(googleEmailTrusted({ email: 'a@co.org', email_verified: true }), false); // personal account on a work address
  assert.equal(googleEmailTrusted({ email: 'a@co.org', email_verified: true, hd: 'other.org' }), false);
  assert.equal(googleEmailTrusted({ email: 'a@gmail.com', email_verified: false }), false);
  assert.equal(googleEmailTrusted({ email: 'not-an-email', email_verified: true }), false);
  assert.equal(googleEmailTrusted(undefined), false);
});
