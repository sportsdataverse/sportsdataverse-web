import test from "node:test";
import assert from "node:assert/strict";
import { replay, replayCsv, summarizeUsage, sampleUsage } from "../lib/usageReplay.ts";

test("zeros count toward the mean and partial, missing and outside rows do not", () => {
  const series = replay(sampleUsage, "2026-01-01", "2026-01-06", "2026-01-04");
  assert.equal(series.outside, 26);
  assert.equal(series.days[4].attempts, null);
  assert.deepEqual(summarizeUsage(series), { spikes: [], mean: 200 / 3, partial: 1, missing: 1,
    peakDays: 3, observed: 4, gap: 6, historical: 285, exports: 9, metadata: 6 });
  assert.match(replayCsv(series), /missing,unknown/);
});

test("allowlisted output and independent weekday medians", () => {
  const raw = sampleUsage.split("\n").map((s, i) => s + (i ? ",private" : ",account_id")).join("\n");
  const series = replay(raw, "2026-01-01", "2026-02-01", "2026-02-01");
  assert.deepEqual(summarizeUsage(series).spikes, ["2026-01-22"]);
  assert.doesNotMatch(replayCsv(series), /private|account_id/);
});

test("invalid dates, duplicates, mix, maxima and missing samples fail closed", () => {
  for (const raw of [sampleUsage.replace("01-01", "02-30"), sampleUsage.replace("01-02", "01-01"),
    sampleUsage.replace("95,", "90,"), sampleUsage.replace("10,false", "102,false"), "a\n1"]) {
    assert.throws(() => replay(raw, "2026-01-01", "2026-02-01", "2026-02-01"));
  }
});
