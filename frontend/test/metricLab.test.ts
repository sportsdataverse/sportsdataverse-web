import test from "node:test";
import assert from "node:assert/strict";
import { evaluateMetric as compute, saveMetric } from "../lib/metricLab.ts";
const rows = [
  { made: 3, shots: 5, opp: "A" },
  { made: 0, shots: 0, opp: "A" },
  { made: 3, shots: 8, opp: "B" },
];
test("shooting, sample rules and empty rates", () => {
  assert.deepEqual(compute(rows, "weighted(made/shots, 3, 0.4, 2)"), [
    (0.6 * 3 + 0.8) / 5,
    null,
    (0.375 * 3 + 0.8) / 5,
  ]);
  assert.deepEqual(compute(rows, "minsample(shots, 5, 2*made+1)"), [
    7,
    null,
    7,
  ]);
  assert.deepEqual(compute(rows, "ifgt(made,0,made,1)"), [3, 1, 3]);
});
test("ordered windows and comparisons", () => {
  assert.deepEqual(compute(rows, "rolling(made,2)"), [null, 1.5, 1.5]);
  assert.deepEqual(compute(rows, "adjust(made,opp)"), [1.5, -1.5, 0]);
  assert.deepEqual(compute(rows, "z(1)"), [null, null, null]);
  assert.equal(compute(rows, "pct(made)")[0], 100);
});
test("definitions never include source rows and retain old versions", () => {
  const old = saveMetric([], "made");
  const next = saveMetric(old, "shots");
  assert.deepEqual(next[0], { formula: "made", version: 1 });
  assert.equal(old.length, 1);
  for (const f of [
    "bad",
    "window.alert()",
    "made.constructor",
    "missing+1",
    "made ".repeat(120),
    "rolling(made,0)",
  ])
    assert.throws(() => compute(rows, f));
});
