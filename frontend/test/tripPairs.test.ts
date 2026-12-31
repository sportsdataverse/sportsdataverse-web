import assert from "node:assert/strict";
import test from "node:test";
import { tripPairs } from "../lib/tripPairs.ts";

const win = { scored: 99, allowed: 96 }, loss = { scored: 94, allowed: 104 };
const runs = [{ games: [win] }, { games: [loss, win] }, { games: [win, win, loss] }];

test("compare a fixed position on the same cohort with signed point changes", () => {
  const r = tripPairs(runs, "3");
  assert.deepEqual([r.excluded, r.pairs.length, r.reversals, r.declined], [2,1,1,1]);
  assert.deepEqual([r.scoring, r.allowed, r.swing], [-5,8,-13]);
  assert.equal(tripPairs(runs, "4").swing, null);
  assert.equal(tripPairs(runs, "2").unchanged, 1);
});

test("last observed never pairs a singleton with itself", () => {
  const r = tripPairs(runs, "Last observed");
  assert.deepEqual(r.pairs.map(p => p.position), [2,3]);
  assert.deepEqual([r.rebounds, r.reversals, r.improved, r.swing], [1,1,1,0]);
});
