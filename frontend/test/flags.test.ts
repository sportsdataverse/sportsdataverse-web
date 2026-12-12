import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audience, decide, flagOn, flagVar, needsPlan, readPlan, type SessionLike, type Viewer } from '../lib/flags.ts';

const VIEWERS: Record<string, Viewer> = {
  public: {},
  customer: { plan: 'free' }, // a Data API account on Free
  noPlanRead: { plan: null }, // signed in, sdv-db couldn't say
  plus: { plan: 'plus' },
  pro: { plan: 'pro' },
  member: { isOrgMember: true, role: 'member' },
  admin: { isOrgMember: true, role: 'admin' },
  exMemberAdmin: { isOrgMember: false, role: 'admin' }, // a stale role without membership is nobody
  memberNoRole: { isOrgMember: true, role: null },
  memberOnPro: { isOrgMember: true, role: 'member', plan: 'pro' },
  adminOnFree: { isOrgMember: true, role: 'admin', plan: 'free' },
  proOddCase: { plan: ' Pro ' }, // sdv-db's spelling drifting still matches
  team: { plan: 'team' }, // no ranking: `pro` does not include Team
};

// flag state -> the viewers it is on for; every other viewer is off
const MATRIX: Record<string, string[]> = {
  '<unset>': [],
  '': [],
  off: [],
  OFF: [],
  admin: ['admin', 'adminOnFree'],
  member: ['member', 'admin', 'memberNoRole', 'memberOnPro', 'adminOnFree'],
  pro: ['pro', 'admin', 'memberOnPro', 'adminOnFree', 'proOddCase'],
  free: ['customer', 'admin', 'adminOnFree'],
  'plus,pro': ['plus', 'pro', 'admin', 'memberOnPro', 'adminOnFree', 'proOddCase'],
  'member,plus': ['member', 'plus', 'admin', 'memberNoRole', 'memberOnPro', 'adminOnFree'],
  ' Member , PRO ': ['member', 'pro', 'admin', 'memberNoRole', 'memberOnPro', 'adminOnFree', 'proOddCase'],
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
  assert.equal(flagVar('packs'), 'SDV_FLAG_PACKS');
});

test('another flag variable does not leak into this one', () => {
  assert.equal(flagOn('pricing', VIEWERS.admin, { SDV_FLAG_OTHER: 'on' }), false);
  assert.equal(flagOn('packs', VIEWERS.public, { SDV_FLAG_PRICING: 'on' }), false);
  assert.equal(flagOn('pricing', VIEWERS.public, { SDV_FLAG_PACKS: 'on' }), false);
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

// decide(): what lib/flagGate.ts runs, with the session and sdv-db counted
function gate(session: SessionLike, plan: string | null = null) {
  const calls = { session: 0, plan: [] as string[] };
  return {
    calls,
    run: (state: string | undefined) =>
      decide(
        'pricing',
        async () => (calls.session++, session),
        async (owner) => (calls.plan.push(owner), plan),
        state === undefined ? {} : { SDV_FLAG_PRICING: state }
      ),
  };
}

test('off and on read neither the session nor sdv-db', async () => {
  for (const state of [undefined, 'off', 'typo', 'on', 'on,pro']) {
    const g = gate({ isOrgMember: true, role: 'admin', owner: 'gh:a' }, 'pro');
    assert.equal(await g.run(state), state?.startsWith('on') ?? false, String(state));
    assert.deepEqual(g.calls, { session: 0, plan: [] }, String(state));
  }
});

test('signed out is off and never reads sdv-db', async () => {
  const g = gate(null, 'pro');
  assert.equal(await g.run('member,pro'), false);
  assert.deepEqual(g.calls, { session: 1, plan: [] });
});

test('a role that decides skips the plan read', async () => {
  for (const [session, state] of [
    [{ isOrgMember: true, role: 'admin', owner: 'gh:a' }, 'pro'],
    [{ isOrgMember: true, role: 'member', owner: 'gh:m' }, 'member,pro'],
  ] as const) {
    const g = gate(session, null);
    assert.equal(await g.run(state), true);
    assert.deepEqual(g.calls.plan, []);
  }
});

test('a plan flag reads the plan once, for the session owner', async () => {
  const on = gate({ owner: 'email:x@y.z' }, 'pro');
  assert.equal(await on.run('pro'), true);
  assert.deepEqual(on.calls.plan, ['email:x@y.z']);
  const off = gate({ owner: 'email:x@y.z' }, 'plus');
  assert.equal(await off.run('pro'), false);
  const unread = gate({ owner: 'email:x@y.z' }, null);
  assert.equal(await unread.run('pro'), false);
  const noOwner = gate({}, 'pro');
  assert.equal(await noOwner.run('pro'), false);
  assert.deepEqual(noOwner.calls.plan, []);
});

test('a member-only flag never reads the plan', async () => {
  const g = gate({ owner: 'email:x@y.z' }, 'pro');
  assert.equal(await g.run('member'), false);
  assert.deepEqual(g.calls.plan, []);
});

test('readPlan takes only a string tier from a 2xx', async () => {
  const res = (status: number, body: string) => async () => new Response(body, { status });
  assert.equal(await readPlan(res(200, '{"tier":"pro","used":3}')), 'pro');
  assert.equal(await readPlan(res(403, '{"tier":"pro"}')), null);
  assert.equal(await readPlan(res(200, '{"tier":5}')), null);
  assert.equal(await readPlan(res(200, '{}')), null);
  assert.equal(await readPlan(res(200, 'null')), null);
  assert.equal(await readPlan(res(200, 'not json')), null);
  assert.equal(await readPlan(async () => { throw new Error('timeout'); }), null);
});
