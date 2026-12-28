import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../lib/leagueImport.ts";
import { dynasty } from "../lib/dynasty.ts";

const profile = { age: 24, position: "QB", low: 0.75, expected: 1, high: 1.5 };
const player = {
  player: "p1",
  position: "QB",
  age: 24,
  games: [10, 8],
  perGame: [{ stat: "pass_td", value: 2 }],
};
const q = {
  years: 2,
  discountPct: 0,
  cohorts: [profile, { ...profile, age: 25, expected: 1.25 }],
  players: [player],
};
test("league scoring, usage, horizon and annual discount", () => {
  const [r] = dynasty(sample, q);
  assert.equal(r.summary.Value, 160);
  assert.equal(
    r.summary.Value,
    r.annual.reduce((sum, a) => sum + a.Projected!, 0),
  );
  assert.equal(dynasty(sample, { ...q, years: 1 })[0].summary.Value, 80);
  const [d] = dynasty(sample, { ...q, discountPct: 25 });
  assert.equal(d.summary.Value, 144);
  assert.equal(d.annual[1].Low, 38.4);
  assert.equal(d.annual[1].High, 76.8);
});
test("missing inputs and unsupported cohorts cannot masquerade as zero", () => {
  for (const patch of [
    { games: [10] },
    { age: 27 },
    { position: "WR" },
    { perGame: [] },
  ]) {
    const [d] = dynasty(sample, { ...q, players: [{ ...player, ...patch }] });
    assert.equal(d.summary.Value, null);
    assert.notEqual(d.summary.Coverage, "Complete");
  }
  assert.equal(
    dynasty(sample, { ...q, players: [{ ...player, games: [0, 0] }] })[0]
      .summary.Value,
    0,
  );
});
test("bounds are ordered for penalties and unknown players are rejected", () => {
  const [p] = dynasty(
    { ...sample, scoring: [{ stat: "pass_td", points: -4 }] },
    q,
  );
  for (const r of p.annual)
    assert.ok(r.Low! <= r.Value! && r.Value! <= r.High!);
  assert.throws(() =>
    dynasty(sample, { ...q, players: [{ ...player, player: "missing" }] }),
  );
  assert.throws(() => dynasty(sample, { ...q, cohorts: [profile, profile] }));
  assert.throws(() =>
    dynasty(sample, { ...q, cohorts: [{ ...profile, low: 1.1 }] }),
  );
});
