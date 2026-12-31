import assert from "node:assert/strict";
import test from "node:test";
import { triage, seasonPhase, fieldChanges } from "../lib/changeTriage.ts";

test("the roster delta separates additional name listings from distinct spellings", () => {
  const row = triage("nba-rosters", 2026)!;
  assert.deepEqual(row.before?.names, { listed: 672, distinct: 580, multi: 86, extra: 92 });
  assert.deepEqual(row.delta, { distinct: -43, extra: -92 });
  assert.equal(row.delta!.distinct + row.delta!.extra, 537 - 672);
  assert.equal(row.timing, "No daily deadline for an archived season");
  assert.equal(row.after.partial, false);
  assert.equal(row.after.coverage.find(r => r.field === "season")?.cell.total, 537);
});

test("unknown releases and incomplete lookup totals cannot supply name deltas", () => {
  assert.equal(triage("unknown", 2026), null);
  const row = triage("mbb-rosters", 2025)!;
  assert.equal(row.before, undefined);
  assert.equal(row.delta, null);
  assert.equal(row.after.names?.listed, 15216);
  assert.equal(row.after.release.rows, 15223);
});

test("approximate schedules leave boundary months explicit and separate projected-field changes", () => {
  assert.equal(seasonPhase(2026, "NBA", "2025-11-15"), "In season");
  assert.equal(seasonPhase(2026, "NBA", "2026-07-07"), "Season boundary");
  assert.equal(seasonPhase(2026, "MBB", "2026-05-02"), "After season");
  assert.equal(seasonPhase(2026, "other", "2026-05-02"), "Unknown");
  assert.deepEqual(fieldChanges(["a", "b"], ["b", "c"]), { added: ["c"], removed: ["a"] });
});
