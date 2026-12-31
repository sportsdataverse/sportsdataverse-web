import { test } from "node:test";
import assert from "node:assert/strict";
import { bootstrap, cap, type Study } from "../lib/relationshipBootstrap.ts";
import { studies } from "../lib/relationshipStudies.ts";
import { relationships } from "../lib/teamRelationships.ts";

function run(s: Study, n = 1000) {
  const engine = bootstrap(s, n);
  let step = engine.next();
  while (!step.done) step = engine.next();
  return step.value;
}

test("team intervals reproduce the plotted and excluded correlations with a fixed seed", () => {
  const report = relationships({})!;
  const [study] = studies(report);
  const result = run(study);
  assert.equal(result.full.estimate, report.summary.pearson);
  assert.equal(result.omitted.estimate, report.summary.without_focus);
  assert.deepEqual(result, run(study));
  assert.deepEqual(result.full.interval!.map(x => x.toFixed(3)), ["0.428", "0.798"]);
  assert.deepEqual([result.full.valid, result.full.undefinedCount], [1000, 0]);
  assert.equal(run(study, 99999).iterations, cap);
  for (const bad of [0, 3.2, Infinity, NaN]) assert.throws(() => run(study, bad), RangeError);
});

test("two observations per game always travel as a pair and a declared exclusion drops the whole cluster", () => {
  const [study] = studies(relationships({ season: "2026", team: "BOS" })!).filter(s => s.unit === "game");
  assert.equal(study.clusters.length, 50);
  for (const { pairs } of study.clusters) assert.deepEqual(pairs[1], [...pairs[0]].reverse());
  const tiny = { ...study, clusters: study.clusters.slice(0, 2).map(c => ({
    key: c.key, pairs: [[1, 3], [3, 1]] as [number, number][],
  })) };
  const result = run(tiny);
  assert.deepEqual(result.omitted.interval, [-1, -1]);
  assert.throws(() => run({ ...tiny, exclude: "unknown" }), RangeError);
});

test("zero-variance resamples remain undefined, and cancellation never mutates the input", () => {
  const [s] = studies(relationships({})!);
  const before = structuredClone(s);
  const generator = bootstrap(s, 1000);
  assert.equal(generator.next().value, 50);
  // Breaking a generator closes the remaining work at the next yield.
  for (const n of generator) {
    assert.equal(n, 100);
    break;
  }
  assert.equal(generator.next().done, true);
  assert.deepEqual(s, before);
  s.clusters.forEach(c => { c.pairs = [[1, 1]]; });
  const result = run(s);
  assert.deepEqual(result.full, { estimate: null, valid: 0, undefinedCount: 1000, interval: null });
});
