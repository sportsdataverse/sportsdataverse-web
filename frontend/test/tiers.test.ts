import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKOUT_TIERS, PRICING_CARDS, TIERS } from '../lib/tiers.ts';

// The owner's decisions (2026-12-05): $5 / $15 / $50 monthly, Commercial from $250, Team = 3 keys.
test('the prices and the Team key count are the decided ones', () => {
  assert.deepEqual(PRICING_CARDS.map((n) => [n, TIERS[n].priceUsd]), [['free', 0], ['plus', 5], ['pro', 15], ['team', 50], ['commercial', 250]]);
  assert.equal(TIERS.commercial.priceFrom, true);
  assert.equal(TIERS.team.keys, 3);
  assert.deepEqual(CHECKOUT_TIERS, ['plus', 'pro', 'team']);
});

// A literal copy of sdv-db python/src/sdv_db/api/tiers.py `TIERS` (main, 2026-12-05):
// [monthly calls, per minute, max rows, max keys, live, bulk export, redistribution].
// A change there is a deliberate edit here too.
const SDV_DB: Record<string, [number, number, number | null, number, boolean, boolean, boolean]> = {
  free: [1_000, 30, 1_000, 1, false, false, false],
  academic: [3_000, 30, 1_000, 1, false, false, false],
  plus: [30_000, 120, 5_000, 1, true, false, false],
  pro: [150_000, 300, null, 1, true, true, false],
  team: [500_000, 600, null, 3, true, true, false],
  commercial: [500_000, 1_200, null, 3, true, true, true],
};

test('every limit matches sdv-db', () => {
  assert.deepEqual(Object.keys(TIERS).sort(), Object.keys(SDV_DB).sort());
  for (const [name, row] of Object.entries(SDV_DB)) {
    const t = TIERS[name as keyof typeof TIERS];
    assert.deepEqual([t.monthlyCalls, t.perMinute, t.maxRows, t.keys, t.live, t.bulkExport, t.redistribution], row, name);
  }
});
