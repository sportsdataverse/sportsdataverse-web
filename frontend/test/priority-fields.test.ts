import assert from "node:assert/strict";
import test from "node:test";
import { fieldChanges } from "../lib/fieldDirectory.ts";

test("season changes reconcile counts and keep both release identities", () => {
  const rows = fieldChanges("nba-schedule", 2024, 2026);
  assert.equal(rows.length, 6);
  for (const r of rows) {
    assert.notEqual(r.start_sha256, r.end_sha256);
    assert.ok(Math.abs(r.difference_pp! - (r.after! / r.after_total! - r.before! / r.before_total!) * 100) < 1e-10);
    assert.equal(r.extra_missing, (r.after_total! - r.after!) - (r.before_total! - r.before!));
  }
});

test("never borrow a season from another dataset or reverse a comparison", () => {
  assert.deepEqual(fieldChanges("mbb-rosters", 2025, 2026), []);
  assert.deepEqual(fieldChanges("nba-schedule", 2025, 2024), []);
});
