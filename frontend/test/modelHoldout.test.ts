import assert from "node:assert/strict";
import { test } from "node:test";
import sample from "../content/modelHoldout.json" with { type: "json" };
import { fieldGoal } from "../lib/publicModels.ts";

test("field goal training precedes the withheld season and records source pins without individual data", () => {
  assert.equal(sample.recipe, fieldGoal.version);
  assert.equal(sample.sharedGames, 0);
  assert.ok(sample.training.last < sample.evaluation.first);
  assert.equal(sample.training.attempts, 5345);
  assert.equal(sample.evaluation.attempts, 2478);
  assert.equal(sample.evaluation.games, 774);
  assert.equal(Object.keys(sample.sources).length, 7);
  for (const hash of [sample.modelSha256, ...Object.values(sample.sources)]) assert.match(hash, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(sample), /game_id|player_name|game_play_number/);
});

test("both bin systems reconcile and distinguish empty, suppressed and measured groups", () => {
  for (const groups of [sample.calibration, sample.yardage]) {
    assert.equal(groups.reduce((n, group) => n + group.attempts, 0), sample.evaluation.attempts);
    assert.ok(groups.some(g => g.attempts === 0));
    assert.ok(groups.some(g => g.attempts > 0 && g.attempts < sample.minimum));
    for (const g of groups) {
      for (const v of [g.predicted, g.observed, g.brier]) {
        if (g.attempts < sample.minimum) assert.equal(v, null);
        else assert.ok(v !== null && v >= 0 && v <= 1);
      }
    }
  }
  const worst = sample.brier * sample.evaluation.attempts - sample.withoutLargestError * (sample.evaluation.attempts - 1);
  assert.ok(worst > sample.brier && worst <= 1);
  assert.equal(sample.brier.toFixed(5), "0.16439");
  assert.equal(sample.baselineBrier.toFixed(5), "0.18496");
});
