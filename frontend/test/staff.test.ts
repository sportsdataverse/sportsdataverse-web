import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isStaff, staffLogins, tierChange } from '../lib/staff.ts';

const env = { SDV_STAFF_LOGINS: ' Alice , @bob,,' };

test('staff: org owners, plus listed members; never a non-member', () => {
  assert.equal(isStaff({ isOrgMember: true, role: 'admin', login: 'saiem' }, {}), true);
  assert.equal(isStaff({ isOrgMember: true, role: 'member', login: 'ALICE' }, env), true);
  assert.equal(isStaff({ isOrgMember: true, role: 'member', login: 'bob' }, env), true);
  assert.equal(isStaff({ isOrgMember: true, role: 'member', login: 'carol' }, env), false);
  assert.equal(isStaff({ isOrgMember: false, role: null, login: 'alice' }, env), false);
  assert.equal(isStaff({ isOrgMember: true, role: 'member', login: '' }, { SDV_STAFF_LOGINS: '' }), false);
  assert.equal(isStaff(null, env), false);
  assert.deepEqual([...staffLogins(env)], ['alice', 'bob']);
});

const ok = { owner: 'email:jane@uni.edu', tier: 'pro', reason: 'contract signed' };

test('a tier change: owner, tier and reason required; overrides whole numbers or empty', () => {
  assert.deepEqual(tierChange({ ...ok, quota_per_month: 5000, rate_per_min: null }, 'saiem'), {
    owner: 'email:jane@uni.edu', tier: 'pro', reason: 'contract signed', quota_per_month: 5000, rate_per_min: null,
  });
  assert.equal((tierChange({ ...ok, owner: ' GH:Jane-Doe ' }, 'saiem') as { owner: string }).owner, 'gh:jane-doe');
  for (const bad of [
    { ...ok, owner: 'jane' },
    { ...ok, tier: 'gold' },
    { ...ok, reason: ' x ' },
    { ...ok, reason: 'x'.repeat(501) },
    { ...ok, quota_per_month: -1 },
    { ...ok, quota_per_month: 1.5 },
    { ...ok, rate_per_min: 0 },
    { ...ok, rate_per_min: '60' },
    null,
  ]) {
    const out = tierChange(bad, 'saiem');
    assert.ok('error' in out && out.status === 422, JSON.stringify(bad));
  }
});

test('staff never change their own tier, and updated_by is never read from the body', () => {
  const self = tierChange({ ...ok, owner: 'gh:Saiem' }, 'saiem');
  assert.ok('error' in self && self.status === 403);
  const out = tierChange({ ...ok, updated_by: 'gh:someone-else' }, 'saiem');
  assert.ok(!('updated_by' in out));
  const route = readFileSync('app/api/platform/staff/tier/route.ts', 'utf8');
  assert.match(route, /updated_by: `gh:\$\{session\.login\}`/);
  assert.equal(route.match(/updated_by/g)?.length, 2); // the doc comment and the stamp
});

test('every staff API route opens with the staff gate', () => {
  for (const name of ['accounts', 'tier-changes', 'tier']) {
    const src = readFileSync(`app/api/platform/staff/${name}/route.ts`, 'utf8');
    assert.match(src, /const \{ (session, )?deny \} = await requireStaffApp\(\);\n  if \(deny\) return deny;/, name);
  }
});

test('/api-docs and its spec route 404 with the api_docs flag off', () => {
  const page = readFileSync('app/(site)/api-docs/page.tsx', 'utf8');
  assert.match(page, /if \(!\(await isFlagOn\("api_docs"\)\)\) notFound\(\);/);
  assert.match(page, /robots:\s*\{[^}]*index:\s*false/);
  const route = readFileSync('app/api/openapi/route.ts', 'utf8');
  assert.match(route, /if \(!\(await isFlagOn\("api_docs"\)\)\) \{\n\s+return NextResponse\.json\(\{ message: "not found", success: false \}, \{ status: 404 \}\);/);
  assert.match(route, /\$\{BASE\}\/openapi\.json/);
  const internal = readFileSync('app/api/platform/openapi/route.ts', 'utf8');
  assert.match(internal, /await requireMemberApp\(\)/);
  assert.match(internal, /\$\{BASE\}\/openapi\/internal\.json/);
});
