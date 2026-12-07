import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audience, flagOn, flagVar, needsPlan, type Viewer } from '../lib/flags.ts';

const VIEWERS: Record<string, Viewer> = {
  public: {},
  customer: { plan: 'free' }, // signed in, no paid plan
  noPlanRead: { plan: null }, // signed in, sdv-db couldn't say
  plus: { plan: 'plus' },
  pro: { plan: 'pro' },
  member: { isOrgMember: true, role: 'member' },
  admin: { isOrgMember: true, role: 'admin' },
  exMemberAdmin: { isOrgMember: false, role: 'admin' }, // a stale role without membership is nobody
};

// flag state -> the viewers it is on for; every other viewer is off
const MATRIX: Record<string, string[]> = {
  '<unset>': [],
  '': [],
  off: [],
  OFF: [],
  admin: ['admin'],
  member: ['member', 'admin'],
  pro: ['pro', 'admin'],
  'plus,pro': ['plus', 'pro', 'admin'],
  'member,plus': ['member', 'plus', 'admin'],
  ' Member , PRO ': ['member', 'pro', 'admin'],
  on: Object.keys(VIEWERS),
  'off,on': [], // off wins
  'on,off': [],
  typo: [], // unknown tokens fail closed
  'admins,members,enterprise': [],
};

for (const [state, onFor] of Object.entries(MATRIX)) {
  test(`SDV_FLAG_PRICING=${JSON.stringify(state)}`, () => {
    const env = state === '<unset>' ? {} : { SDV_FLAG_PRICING: state };
    for (const [who, viewer] of Object.entries(VIEWERS)) {
      assert.equal(flagOn('pricing', viewer, env), onFor.includes(who), `${who}`);
    }
  });
}

test('the variable name follows the flag name', () => {
  assert.equal(flagVar('pricing'), 'SDV_FLAG_PRICING');
});

test('another flag variable does not leak into this one', () => {
  assert.equal(flagOn('pricing', VIEWERS.admin, { SDV_FLAG_OTHER: 'on' }), false);
});

test('the plan is read only when a plan decides it', () => {
  assert.equal(needsPlan(audience('pricing', {})), false);
  assert.equal(needsPlan(audience('pricing', { SDV_FLAG_PRICING: 'member' })), false);
  assert.equal(needsPlan(audience('pricing', { SDV_FLAG_PRICING: 'on,pro' })), false);
  assert.equal(needsPlan(audience('pricing', { SDV_FLAG_PRICING: 'pro' })), true);
});

test('off reads as no audience at all (the gate skips the session read)', () => {
  for (const s of [undefined, 'off', 'typo', 'off,admin']) {
    const a = audience('pricing', s === undefined ? {} : { SDV_FLAG_PRICING: s });
    assert.deepEqual(a, { everyone: false, admin: false, member: false, plans: [] });
  }
});
