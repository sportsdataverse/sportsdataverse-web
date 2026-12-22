import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHECKOUT_TIERS, LIVE_LEAGUES, PRICING_CARDS, TIERS, labelList } from '../lib/tiers.ts';

// The owner's decisions: $5 / $15 / $50 monthly, Enterprise from $250 (2026-12-05); the labels
// Hobby, Developer, Live and Enterprise, one key on every plan, live on Live and Enterprise only,
// and no redistribution on any plan (2026-12-11). The keys never change.
test('the prices, labels and keys are the decided ones', () => {
  assert.deepEqual(PRICING_CARDS.map((n) => [n, TIERS[n].priceUsd]), [['free', 0], ['plus', 5], ['pro', 15], ['team', 50], ['commercial', 250]]);
  assert.deepEqual(Object.entries(TIERS).filter(([, t]) => t.priceFrom).map(([n]) => n), ['commercial']);
  assert.deepEqual(Object.fromEntries(Object.values(TIERS).map((t) => [t.name, t.label])), {
    free: 'Free',
    academic: 'Academic',
    plus: 'Hobby',
    pro: 'Developer',
    team: 'Live',
    commercial: 'Enterprise',
  });
  assert.deepEqual(CHECKOUT_TIERS, ['plus', 'pro', 'team']);
  assert.equal(labelList(CHECKOUT_TIERS), 'Hobby, Developer and Live');
  assert.equal(labelList(['team']), 'Live');
  assert.ok(Object.values(TIERS).every((t) => !('redistribution' in t)));
});

// A literal copy of sdv-db python/src/sdv_db/api/tiers.py `TIERS` (2026-12-11):
// [monthly calls, per minute, max rows, max keys, paid tables, live, bulk export].
// It catches an edit to lib/tiers.ts alone; it can't see a change in sdv-db, so
// a change there means updating both by hand.
const SDV_DB: Record<string, [number, number, number | null, number, boolean, boolean, boolean]> = {
  free: [1_000, 30, 1_000, 1, false, false, false],
  academic: [3_000, 30, 1_000, 1, false, false, false],
  plus: [30_000, 120, 5_000, 1, true, false, false],
  pro: [150_000, 300, 10_000, 1, true, false, true],
  team: [500_000, 600, 20_000, 1, true, true, true],
  commercial: [500_000, 1_200, null, 1, true, true, true],
};

test('every limit matches sdv-db', () => {
  assert.deepEqual(Object.keys(TIERS).sort(), Object.keys(SDV_DB).sort());
  for (const [name, row] of Object.entries(SDV_DB)) {
    const t = TIERS[name as keyof typeof TIERS];
    assert.deepEqual([t.monthlyCalls, t.perMinute, t.maxRows, t.keys, t.paidTables, t.live, t.bulkExport], row, name);
  }
});

// sdv-db runs a live writer for these (docs/api-tiers.md): cfb, nfl, then nba, wnba, mbb, wbb.
test('the plan pages name every live league from the one list', () => {
  assert.deepEqual([...LIVE_LEAGUES], ['NFL', 'FBS college football', 'NBA', 'WNBA', "Division I men's and women's basketball"]);
  for (const f of ['app/(site)/pricing/page.tsx', 'app/(site)/pricing/compare/page.tsx']) {
    const src = readFileSync(f, 'utf8');
    assert.match(src, /LIVE_LEAGUES\.join\(", "\)/, f);
    assert.match(src, /Live feed/, f);
    assert.doesNotMatch(src, /college football/, f);
  }
});
