import assert from "node:assert/strict";
import test from "node:test";
import {
  compareIdentity,
  examples,
  identitySchema,
} from "../lib/teamIdentity.ts";

test("football compares the same classified mix to two league distributions", () => {
  const s = identitySchema.parse(examples.Football);
  const a = compareIdentity(s, [0, 1], "East");
  assert.deepEqual(
    a.slice(0, 3).map((r) => r.Value),
    [50, 60, 5.8],
  );
  assert.equal(a[1].Percentile, 75);
  assert.equal(compareIdentity(s, [0, 1], "West")[1].Percentile, 0);
  assert.equal(a[4].Percentile, 25);
});
test("basketball leaves unsupported measures out and excludes empty attempts", () => {
  const s = identitySchema.parse(examples.Basketball);
  const t = s.teams[1];
  assert.equal(t.sport, "basketball");
  t.attempts = t.threes = 0;
  const rows = compareIdentity(s, [0, 1], "North");
  assert(!rows.some((r) => r.Measure.includes("Pass")));
  assert.equal(rows[4].Value, null);
  assert.equal(rows[4].Percentile, null);
  assert.equal(rows[1].Peers, 1);
  assert.equal(rows[1].Percentile, 50);
});
test("reject mixed sports, duplicate participants and impossible shot counts", () => {
  const a = examples.Football.teams[0],
    b = examples.Basketball.teams[0];
  for (const t of [
    [a, a],
    [a, b],
    [b, { ...b, team: "Other", threes: 999 }],
  ])
    assert.throws(() => identitySchema.parse({ season: 2023, teams: t }));
});
