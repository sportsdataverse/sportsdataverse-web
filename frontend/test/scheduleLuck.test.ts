import assert from "node:assert/strict";
import test from "node:test";
import { sample } from "../lib/leagueImport.ts";
import { scheduleLuck } from "../lib/scheduleLuck.ts";
const league = {
  ...sample,
  teams: ["A", "B", "C", "D"].map((id) => ({ id, name: id })),
};
const win = { week: 1, state: "final", a: "A", b: "B", scoreA: 10, scoreB: 9 };
const other = { ...win, a: "C", b: "D", scoreB: 8 };
test("two wins and a tie give five sixths and season totals use unrounded fractions", () => {
  const tie = { ...win, week: 2, scoreB: 10 };
  const [a] = scheduleLuck(league, [tie, win, other]);
  assert.equal(a.included[0].Expected, 5 / 6);
  assert.equal(a.actual, 1.5);
  assert.equal(a.expected, 5 / 6 + 0.5);
  assert.equal(a.luck, a.actual - a.expected);
  assert.equal(
    a.expected,
    a.included.reduce((n, w) => n + w.Expected, 0),
  );
});
test("byes and open games never count as losses or enter opponent pools", () => {
  const rows = scheduleLuck(league, [
    win,
    { ...other, state: "open" },
    { week: 2, state: "bye", a: "A" },
  ]);
  assert.deepEqual(
    rows.map((t) => t.included.length),
    [1, 1, 0, 0],
  );
  assert.deepEqual(
    rows.map((t) => t.expected),
    [1, 0, 0, 0],
  );
  assert.equal(rows[0].included[0].Opponents, 1);
});
test("unknown, repeated, self and incomplete final matchups fail validation", () => {
  for (const bad of [
    [win, win],
    [win, { week: 1, state: "bye", a: "A" }],
    [{ ...win, b: "Z" }],
    [{ ...win, b: "A" }],
    [{ ...win, scoreB: null }],
  ])
    assert.throws(() => scheduleLuck(league, bad));
});
test("actual and expected wins balance even for negative scores and ties", () => {
  const rows = scheduleLuck(league, [{ ...win, scoreB: -1 }, other]);
  assert.equal(
    rows.reduce((n, r) => n + r.actual, 0),
    2,
  );
  assert(Math.abs(rows.reduce((n, r) => n + r.expected, 0) - 2) < 1e-10);
});
