import assert from "node:assert/strict";
import test from "node:test";
import { shiftMargins } from "../lib/marginShift.ts";

const games = [-3,-2,0,3].map(n => ({ scored: 100 + n, allowed: 100 }));

test("hypothetical ties get half credit and crossings stay in the original denominator", () => {
  const r = shiftMargins(games, 3, 0, 3);
  assert.deepEqual(r.rows.map(g => g.adjusted), ["Tie","Win","Win","Win"]);
  assert.deepEqual([r.flips, r.changed.length, r.gained, r.crossings, r.rate], [1,3,2,1,0.875]);
  assert.deepEqual(r.changed.map(g => g.before), [-3,-2,0]);
  assert.equal(games[0].scored, 97);
});

test("adverse shift applies the lower band edge even for unbounded wide samples", () => {
  const r = shiftMargins([games[0], games[3]], -4, 3, null);
  assert.deepEqual([r.flips, r.crossings, r.gained, r.losses, r.rate], [1,1,-1,2,0]);
  assert.equal(shiftMargins([], 3, 0, 5).rate, null);
});
