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
