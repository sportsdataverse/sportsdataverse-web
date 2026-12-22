import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { OVERRIDE_MAX, feedbackPage, holdRelease, isStaff, ownerAction, parseOverride, staffLogins, tierChange } from '../lib/staff.ts';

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
    { ...ok, owner: 'email:a@b%2f.c' },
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
  assert.match(route, /updated_by: `gh:\$\{session\.login\.toLowerCase\(\)\}`/);
  assert.equal(route.match(/updated_by/g)?.length, 2); // the doc comment and the stamp
});

test('suspend and hold release: a reason, never your own account, and the staff login is the actor', () => {
  assert.deepEqual(ownerAction({ owner: ' GH:Jane ', reason: ' fraud ', updated_by: 'gh:x' }, 'saiem'), {
    owner: 'gh:jane', reason: 'fraud',
  });
  const self = ownerAction({ owner: 'gh:Saiem', reason: 'testing' }, 'saiem');
  assert.ok('error' in self && self.status === 403);
  for (const bad of [{ owner: 'gh:jane' }, { owner: 'gh:jane', reason: 'x' }, { owner: 'jane', reason: 'fraud' }, null]) {
    const out = ownerAction(bad, 'saiem');
    assert.ok('error' in out && out.status === 422, JSON.stringify(bad));
  }
  // an address sdv-db accepts must be suspendable: ? # % before the @ go out percent-encoded
  assert.ok(!('error' in ownerAction({ owner: 'email:a#1?x%2f@b.c', reason: 'fraud' }, 'saiem')));
  const suspend = readFileSync('app/api/platform/staff/suspend/route.ts', 'utf8');
  assert.match(suspend, /ownerAction\(body, session\.login\)/);
  assert.match(suspend, /encodeURIComponent\(/);

  // a hold release gives a tier back: not on your own account, and only a hold that exists
  const holds = { holds: [{ subscription_id: 'sub_1', owner: 'gh:saiem' }, { subscription_id: 'sub_2', owner: 'email:a@b.c' }] };
  assert.deepEqual(holdRelease(holds, 'sub_2', 'saiem'), { ok: true });
  assert.equal((holdRelease(holds, 'sub_1', ' Saiem ') as { status: number }).status, 403);
  assert.equal((holdRelease(holds, 'sub_9', 'saiem') as { status: number }).status, 404);
  assert.equal((holdRelease(null, 'sub_1', 'saiem') as { status: number }).status, 404);
  const billing = readFileSync('app/api/platform/staff/billing/route.ts', 'utf8');
  assert.match(billing, /holdRelease\(await holds\.json\(\)\.catch\(\(\) => null\), id, session\.login\)/);
  assert.ok(billing.indexOf('holdRelease(') < billing.lastIndexOf('/release`'), 'checked before the release is sent');
  assert.match(billing, /if \("error" in may\) return NextResponse\.json\(\{ message: may\.error, success: false \}, \{ status: may\.status \}\);/);
  assert.match(billing, /if \(!VIEWS\.includes\(view\)\) \{/);

  for (const name of ['suspend', 'billing']) {
    const route = readFileSync(`app/api/platform/staff/${name}/route.ts`, 'utf8');
    assert.match(route, /updated_by: `gh:\$\{session\.login\.toLowerCase\(\)\}`/, name);
    assert.doesNotMatch(route, /body\??\.updated_by/, name);
    assert.match(route, /await rateLimited\(/, name);
  }
});

test('the staff lists page: a cursor for customers, slices for the mirror, and a filter starts over', () => {
  const rows = Array.from({ length: 5 }, (_, i) => i);
  assert.deepEqual(feedbackPage(rows, 0, false, 41, 2), { entries: rows, older: 41 }); // sdv-db paged it
  assert.deepEqual(feedbackPage(rows, 3, false, null, 2), { entries: rows, older: null });
  assert.deepEqual(feedbackPage(rows, 0, false, undefined, 2).older, null);
  assert.deepEqual(feedbackPage(rows, 0, true, 41, 2), { entries: [0, 1], older: 0 }); // 0: a marker, not an id
  assert.deepEqual(feedbackPage(rows, 1, true, null, 2), { entries: [2, 3], older: 0 });
  assert.deepEqual(feedbackPage(rows, 2, true, null, 2), { entries: [4], older: null });
  assert.deepEqual(feedbackPage([0, 1], 0, true, null, 2), { entries: [0, 1], older: null }); // exactly one page

  const dir = 'app/(platform)/platform/staff';
  const feedback = readFileSync(`${dir}/feedback/FeedbackClient.tsx`, 'utf8');
  assert.equal(feedback.match(/setBefore\(\[\]\);/g)?.length, 2); // the source and the status filter
  assert.match(feedback, /if \(!gop && before\.length\) params\.set\("before_id"/); // the mirror's marker is never sent
  assert.match(feedback, /on=\{older === null \? undefined :/); // 0 still turns the page
  const signins = readFileSync(`${dir}/signins/SigninsClient.tsx`, 'utf8');
  assert.match(signins, /set\(e\.target\.value\);\n    setBefore\(\[\]\);/);
  const list = readFileSync(`${dir}/StaffClient.tsx`, 'utf8');
  assert.equal(list.match(/setOffset\(0\);/g)?.length, 2); // a new search and a new tier
  assert.match(list, /offset: String\(offset\)/);
  // rows kept from the page or filter before are never paged from, or labeled as the new range
  assert.match(list, /const settled = !accounts\.isLoading && !accounts\.error;/);
  assert.match(list, /back=\{settled && offset \?/);
  assert.match(list, /settled && accounts\.data && accounts\.data\.total > offset \+ rows\.length/);
  assert.match(signins, /on=\{!isLoading && rows\.length === 100 \?/);
  assert.match(readFileSync('app/(platform)/platform/admin/traffic/TrafficClient.tsx', 'utf8'), /\{isLoading && data \? \(\n\s+<p role="status"/);

  // one account: a failed refresh keeps the page, and no suspending before its table exists
  const account = readFileSync(`${dir}/account/AccountClient.tsx`, 'utf8');
  assert.match(account, /if \(error && !data\) return <LoadError/);
  assert.match(account, /\{error \? \(\n[^\n]+\n\s+<div[^\n]+\n\s+<LoadError error=\{error\} what="this account again/); // and says so, with a retry
  assert.match(account, /onClick=\{\(\) => mutate\(\)\}/);
  assert.match(account, /disabled=\{data\.suspensions === null\}/);
  // an error says what the API said, never a guess at the cause
  const shared = readFileSync(`${dir}/shared.tsx`, 'utf8');
  assert.match(shared, /throw Object\.assign\(new Error\(`HTTP \$\{res\.status\}`\), \{ said: said\(out\) \}\);/);
  assert.match(shared, /Couldn&apos;t load \{what\}\{why \? `: \$\{why\}` : "\."\}/);
  // route guards: a dot segment would send the admin key to another path; a status is from the list
  assert.match(readFileSync('app/api/platform/staff/account/route.ts', 'utf8'), /owner === "\." \|\| owner === "\.\."/);
  assert.match(readFileSync('app/api/platform/staff/feedback/route.ts', 'utf8'), /!Number\.isSafeInteger\(body\?\.id\) \|\| body\.id < 1 \|\| !STATUSES\.includes\(body\?\.status\)/);
});

test('the Queries page sends a name from the list, never SQL, and only a good CSV answer is a file', () => {
  const route = readFileSync('app/api/platform/staff/queries/route.ts', 'utf8');
  const name = new RegExp(route.match(/const NAME = \/(.+)\/;/)![1]);
  for (const ok of ['near_quota', 'top_customers', 'a1']) assert.ok(name.test(ok), ok);
  for (const bad of ['', '..', 'a/b', 'a%2fb', 'Near_Quota', 'a b', 'a;select 1', 'a?x=1', 'x'.repeat(65)]) {
    assert.ok(!name.test(bad), bad);
  }
  assert.match(route, /if \(!NAME\.test\(name\)\) \{\n    return NextResponse\.json\(\{ message: "no such query", success: false \}, \{ status: 422 \}\);/);
  assert.match(route, /const PARAMS = \["days", "limit", "offset", "format"\];/); // nothing else is passed on
  assert.match(route, /for \(const p of PARAMS\) \{\n    const v = src\.get\(p\);\n    if \(v\) qs\.set\(p, v\);/);
  assert.match(route, /keysApi\(`\/v1\/admin\/queries\/\$\{name\}\?\$\{qs\}`\)/); // the checked name, the copied params
  assert.match(route, /"Cache-Control": "private, no-store"/);
  assert.match(route, /if \(!res\.ok \|\| qs\.get\("format"\) !== "csv"\) return forward\(res\);/);
  const client = readFileSync('app/(platform)/platform/staff/queries/QueriesClient.tsx', 'utf8');
  assert.equal(client.match(/setOffset\(0\);/g)?.length, 2); // a new query and a new window start at the top
  assert.match(client, /shouldRetryOnError: false/); // a timed-out query is not run again on its own
  assert.match(client, /const DAYS = \[1, 7, 30, 90\];/); // sdv-db refuses more than 90
  assert.match(client, /typeof v === "object" && v !== null \? JSON\.stringify\(v\)/);
  assert.match(client, /on=\{data\?\.set_up && rows\.length === PAGE \?/);
  assert.match(client, /!data\.set_up \? \(\n\s+<Note>Not set up on the Data API yet/);
  assert.match(readFileSync('app/(platform)/platform/staff/layout.tsx', 'utf8'), /href: "\/platform\/staff\/queries", label: "Queries"/);
});

test('every staff API route opens with the staff gate', () => {
  for (const name of readdirSync('app/api/platform/staff')) {
    const src = readFileSync(`app/api/platform/staff/${name}/route.ts`, 'utf8');
    const handlers = src.match(/export async function [A-Z]+\(/g) ?? [];
    const gates = src.match(/\) \{\n  const \{ (session, )?deny \} = await requireStaffApp\(\);\n  if \(deny\) return deny;/g) ?? [];
    assert.ok(handlers.length > 0 && gates.length === handlers.length, name);
  }
});

test('/api-docs forwards to the members page and its spec route 404s with the api_docs flag off', () => {
  const page = readFileSync('app/(site)/api-docs/page.tsx', 'utf8');
  assert.match(page, /if \(!\(await isFlagOn\("api_docs"\)\)\) redirect\("\/platform\/api-docs"\);/);
  // noindex until the flag is on for everyone; test/sitemap.test.ts holds the sitemap to the same rule
  assert.match(page, /\.\.\.\(audience\("api_docs"\)\.everyone \? \{\} : \{ robots: \{ index: false \} \}\)/);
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
  const client = readFileSync('app/(platform)/platform/staff/shared.tsx', 'utf8');
  assert.match(client, /if \(!res\.ok\) \{\n    const out = await res\.json\(\)\.catch\(\(\) => null\);\n    throw Object\.assign\(new Error/);
});
