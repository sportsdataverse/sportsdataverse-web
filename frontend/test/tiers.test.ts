import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKOUT_TIERS, PRICING_CARDS, TIERS, tierLabel } from '../lib/tiers.ts';

// The owner's decisions (2026-12-05): $5 / $15 / $50 monthly, Commercial from $250, Team = 3 keys.
test('the prices and the Team key count are the decided ones', () => {
  assert.deepEqual(PRICING_CARDS.map((n) => [n, TIERS[n].priceUsd]), [['free', 0], ['plus', 5], ['pro', 15], ['team', 50], ['commercial', 250]]);
  assert.equal(TIERS.commercial.priceFrom, true);
  assert.equal(TIERS.team.keys, 3);
  assert.deepEqual(CHECKOUT_TIERS, ['plus', 'pro', 'team']);
});

test('each step up gives at least as much as the one below', () => {
  const order = ['free', 'plus', 'pro', 'team', 'commercial'] as const;
  for (let i = 1; i < order.length; i++) {
    const [a, b] = [TIERS[order[i - 1]], TIERS[order[i]]];
    assert.ok(b.monthlyCalls >= a.monthlyCalls && b.perMinute >= a.perMinute && b.keys >= a.keys, order[i]);
  }
});

test('an API tier name the site does not know is shown as is', () => {
  assert.equal(tierLabel('team'), 'Team');
  assert.equal(tierLabel('internal'), 'internal');
});
