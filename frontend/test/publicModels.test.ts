import test from "node:test";
import assert from "node:assert/strict";
import { fieldGoal, reportChecksum, reproduce, scorecard, validationRows } from "../lib/publicModels.ts";

test("public model report covers all held-out seasons and reproduces the two published rows", () => {
  assert.equal(fieldGoal.through - fieldGoal.from + 1, fieldGoal.folds);
  assert.equal(fieldGoal.folds, 23);
  assert.equal(fieldGoal.attempts, 44835);
  assert.deepEqual(validationRows.map(r => r.Brier), ["0.173890", "0.173951"]);
  assert.deepEqual(validationRows.map(r => r["Calibration slope"]), ["0.977", "0.991"]);
  assert.ok(reproduce.includes(fieldGoal.report) && reproduce.includes(fieldGoal.checksum));
  assert.doesNotMatch(JSON.stringify(fieldGoal), /training_frame|token|owner|predictions|\.parquet/);
});

test("the scorecard compares raw aggregate scores before rounding and supports the tradeoff described", () => {
  const delta = scorecard.currentMinusPrevious;
  assert.equal(delta.brier, fieldGoal.current.brier - fieldGoal.previous.brier);
  assert.equal(delta.brier.toFixed(7), "-0.0000611");
  assert.equal(delta.slopeDistance, Math.abs(fieldGoal.current.slope - 1) - Math.abs(fieldGoal.previous.slope - 1));
  assert.equal(delta.slopeDistance.toFixed(4), "0.0137");
  assert.ok(scorecard.current.slope < 1 && scorecard.previous.slope < 1);
  assert.deepEqual(validationRows.map(row => row["Distance from 1"]), ["0.0228", "0.0091"]);
  assert.deepEqual(validationRows.map(row => row["Gap (pp)"]), ["-0.0117", "-0.0258"]);
  assert.equal(scorecard.current.predictedMinusObservedPp, 100 * (fieldGoal.current.mean - fieldGoal.observed));
});

test("aggregate JSON carries source attribution and pins the same report as the checksum file", () => {
  const exported = JSON.parse(JSON.stringify(scorecard));
  assert.equal(exported.report, fieldGoal.report);
  assert.match(exported.reportSha256, /^[0-9a-f]{64}$/);
  assert.equal(reportChecksum, exported.reportSha256 + "  " + new URL(exported.report).pathname.split("/").pop() + "\n");
  assert.match(exported.attribution, /SportsDataverse/);
  assert.equal(exported.license, "https://creativecommons.org/licenses/by/4.0/");
  assert.equal(exported.current.version, "2026-12-12");
  assert.equal(exported.previous.version, "2026-12-01");
  assert.doesNotMatch(JSON.stringify(exported), /training_frame|token|owner|predictions|\.parquet/);
});
