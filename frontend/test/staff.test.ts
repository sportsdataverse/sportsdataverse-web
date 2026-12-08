import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OVERRIDE_MAX, isStaff, parseOverride, staffLogins, tierChange } from '../lib/staff.ts';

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
    { ...ok, quota_per_month: Number.NaN },
    { ...ok, quota_per_month: Number.POSITIVE_INFINITY },
    { ...ok, owner: 'gh:a/../b' },
    { ...ok, owner: 'gh:a?tier=internal' },
    { ...ok, owner: 'email:a@b.c/x y' },
    { ...ok, owner: 'email:a@b.c/x' },
    { ...ok, owner: 'email:a@b/../keys/k1' },
    { ...ok, owner: 'email:a@b?tier=x' },
    { ...ok, owner: 'email:a@b#frag' },
    { ...ok, owner: 'email:a%2f@b.c' },
    { ...ok, quota_per_month: OVERRIDE_MAX + 1 },
    null,
  ]) {
    const out = tierChange(bad, 'saiem');
    assert.ok('error' in out && out.status === 422, JSON.stringify(bad));
  }
});

test('the dialog reads an override as digits only, so a typo never clears it', () => {
  assert.equal(parseOverride('', 0), null);
  assert.equal(parseOverride('  ', 1), null);
  assert.equal(parseOverride(' 5000 ', 0), 5000);
  assert.equal(parseOverride('0', 0), 0);
  assert.equal(parseOverride(String(OVERRIDE_MAX), 0), OVERRIDE_MAX);
  for (const bad of ['1,000', '5k', 'abc', '1e3', '0x10', '0b11', '-1', '1.5', '1 000', String(OVERRIDE_MAX + 1)]) {
    assert.equal(parseOverride(bad, 0), undefined, bad);
  }
  assert.equal(parseOverride('0', 1), undefined); // a rate of 0 would block every call
  const dialog = readFileSync('app/(platform)/platform/staff/StaffClient.tsx', 'utf8');
  assert.match(dialog, /const quotaN = parseOverride\(quota, 0\);/);
  assert.match(dialog, /const rateN = parseOverride\(rate, 1\);/);
  assert.match(dialog, /disabled=\{busy \|\| badNumber \|\|/);
});

test('staff never change their own tier, and updated_by is never read from the body', () => {
  for (const owner of ['gh:Saiem', ' GH:SAIEM ']) {
    const self = tierChange({ ...ok, owner }, 'saiem');
    assert.ok('error' in self && self.status === 403, owner);
  }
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

test('/api-docs forwards to the members page and its spec route 404s with the api_docs flag off', () => {
  const page = readFileSync('app/(site)/api-docs/page.tsx', 'utf8');
  assert.match(page, /if \(!\(await isFlagOn\("api_docs"\)\)\) redirect\("\/platform\/api-docs"\);/);
  assert.match(page, /robots:\s*\{[^}]*index:\s*false/);
  const route = readFileSync('app/api/openapi/route.ts', 'utf8');
  assert.match(route, /if \(!\(await isFlagOn\("api_docs"\)\)\) \{\n\s+return NextResponse\.json\(\{ message: "not found", success: false \}, \{ status: 404 \}\);/);
  assert.match(route, /\$\{BASE\}\/openapi\.json/);
  // A gated answer is per viewer: shared caching only once the flag is open to everyone.
  assert.match(route, /const shared = audience\("api_docs"\)\.everyone;/);
  assert.match(route, /shared \? "public, max-age=600, s-maxage=3600" : "private, max-age=600"/);
  const internal = readFileSync('app/api/platform/openapi/route.ts', 'utf8');
  assert.match(internal, /await requireMemberApp\(\)/);
  assert.match(internal, /\$\{BASE\}\/openapi\/internal\.json/);
  // An empty env entry (as .env.example ships them) must fall through to the next key.
  assert.match(route, /SDV_DATA_READ_KEY \|\| process\.env\.SDV_DATA_ADMIN_KEY/);
  assert.match(internal, /SDV_DATA_ADMIN_KEY \|\| process\.env\.SDV_KEYS_ADMIN_KEY/);
  // SWR shows its error state only when the fetcher throws.
  const client = readFileSync('app/(platform)/platform/staff/StaffClient.tsx', 'utf8');
  assert.match(client, /if \(!res\.ok\) throw new Error/);
});
