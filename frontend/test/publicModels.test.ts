import test from "node:test";
import assert from "node:assert/strict";
import { fieldGoal, reproduce, validationRows } from "../lib/publicModels.ts";

test("public model report covers all held-out seasons and reproduces the two published rows", () => {
  assert.equal(fieldGoal.through - fieldGoal.from + 1, fieldGoal.folds);
  assert.equal(fieldGoal.folds, 23);
  assert.equal(fieldGoal.attempts, 44835);
  assert.deepEqual(validationRows.map(r => r.Brier), ["0.173890", "0.173951"]);
  assert.deepEqual(validationRows.map(r => r["Calibration slope"]), ["0.977", "0.991"]);
  assert.ok(reproduce.includes(fieldGoal.report) && reproduce.includes(fieldGoal.checksum));
  assert.doesNotMatch(JSON.stringify(fieldGoal), /training_frame|token|owner|predictions|\.parquet/);
});
