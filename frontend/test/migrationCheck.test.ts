import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { migrationCheck } from "../scripts/migration-check.mjs";

function fixture() {
  const doc = readFileSync(new URL("../scripts/migration-check.md", import.meta.url), "utf8");
  return JSON.parse(doc.split("```json")[1].split("```")[0]);
}

test("documented rehearsal holds on technical and process evidence separately", () => {
  const sample = fixture();
  assert.deepEqual(migrationCheck(sample).missing, ["independentReview"]);
  sample.controls.independentReview = true;
  assert.equal(migrationCheck(sample).status, "HOLD");
  sample.drill.reverseSyncTested = true;
  assert.equal(migrationCheck(sample).status, "REVIEW");
  assert.equal(migrationCheck(sample).cutoverAuthorized, false);
  for (const key of Object.keys(sample.controls)) {
    const controls = { ...sample.controls, [key]: false };
    assert.equal(migrationCheck({ ...sample, controls }).status, "HOLD");
    delete controls[key];
    assert.throws(() => migrationCheck({ ...sample, controls }));
  }
  assert.throws(() => migrationCheck({ ...sample, email: "private" }));
});

test("a report cannot relax the recovery targets or substitute totals for reconciled changes", () => {
  const sample = fixture();
  sample.controls.independentReview = true;
  sample.drill.reverseSyncTested = true;
  sample.drill.elapsedSeconds = 900;
  assert.equal(migrationCheck(sample).status, "REVIEW");
  const hold = (change: object) => {
    const report = migrationCheck({ ...sample, ...change });
    assert.equal(report.status, "HOLD");
    assert.equal(report.cutoverAuthorized, false);
  };
  hold({ drill: { ...sample.drill, timeTargetSeconds: 901 } });
  hold({ drill: { ...sample.drill, elapsedSeconds: 901 } });
  hold({ drill: { ...sample.drill, recoveryTargetSeconds: 1, recoveryPointSeconds: 1 } });
  hold({ custody: undefined });
  hold({ custody: { ...sample.custody, restoredBy: sample.custody.capturedBy } });
  for (const key of ["separateStorage", "originalAccountDisabled", "originalMachineUnavailable",
    "separateKeyAccess", "alteredCopyRejected"]) {
    hold({ custody: { ...sample.custody, [key]: false } });
  }
  assert.throws(() => migrationCheck({ ...sample, custody: { ...sample.custody, capturedBy: 0 } }));
  hold({ receipts: undefined });
  hold({ receipts: { ...sample.receipts, acknowledged: 0, matched: 0 } });
  hold({ receipts: { ...sample.receipts, matched: 39 } });
  for (const key of ["missing", "changed", "unexpected", "pending", "duplicates"]) {
    hold({ receipts: { ...sample.receipts, [key]: 1 } });
  }
  assert.throws(() => migrationCheck({ ...sample, receipts: { ...sample.receipts, raw: [] } }));
});
