import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { binCounts, distribution, percentile, practice, referenceRank, summaryCsv, type Settings } from "../lib/csvDistribution.ts";

const options: Settings = { field: 0, marker: "NA", unique: false, bins: 5, factor: 1.5 };
function analyze(values: number[], config: Partial<Settings> = {}) {
  const sheet = parseCsv(["score", ...values].join("\n"));
  return distribution(sheet, { ...options, ...config }).data!;
}

test("type 7 quantiles include both endpoints, ties, and singleton scores", () => {
  const sorted = [-1, 0, 0, 7];
  assert.deepEqual([0, 25, 50, 75, 100].map(p => percentile(sorted, p)), [-1, -0.25, 0, 1.75, 7]);
  assert.equal(percentile([], 0), null);
  assert.equal(percentile([10], 90), 10);
  for (const p of [NaN, -1, 101, 1.5]) assert.equal(percentile(sorted, p), null);
});

test("score ranks report ties separately and include them at the reference", () => {
  const scores = [-2, 0, 0, 2, 3];
  assert.deepEqual(referenceRank(scores, "0"), { below: 1, equal: 2, above: 2, atOrBelow: 60 });
  assert.equal(referenceRank(scores, "-3")?.atOrBelow, 0);
  assert.equal(referenceRank(scores, "4")?.atOrBelow, 100);
  for (const raw of ["NA", "001", "1e2", "9007199254740992", "0." + "0".repeat(350) + "1"])
    assert.equal(referenceRank(scores, raw), null);
});

test("deduplication uses complete records, and the audit accounts for exclusions", () => {
  const sheet = parseCsv(practice);
  const { counts, data } = distribution(sheet, { ...options, field: 1, unique: true });
  assert.deepEqual(counts, { numeric: 8, missing: 2, other: 1, skipped: 1 });
  assert.deepEqual(data!.audit.slice(7).map(r => r.status), ["High", "Missing", "Missing", "Other", "Repeated row"]);
  assert.deepEqual(data!.histogram.map(b => b.count), [6, 1, 0, 0, 1]);
  assert.equal(data!.summary.median, 14.5);
  assert.doesNotMatch(summaryCsv(data!, 50), /points|pending/);
  assert.equal(distribution(sheet, options).data, null);
});

test("bins include their left edge and the final maximum exactly once", () => {
  const sample = analyze([-5, -3, -1, 1, 3, 5]);
  assert.deepEqual(sample.audit.map(r => r.bin), [1, 2, 3, 4, 5, 5]);
  assert.deepEqual(sample.histogram.map(b => b.cumulative_count), [1, 2, 3, 4, 6]);
  assert.equal(analyze([3, 3]).histogram.length, 1);
  assert.equal(analyze([1, 1 + Number.EPSILON]).histogram.length, 1);
});

test("zero IQR and exact fence equality use strict outlier comparisons", () => {
  assert.deepEqual(analyze([-1, 0, 0, 0, 1]).audit.map(r => r.status), ["Low", "Inside", "Inside", "Inside", "High"]);
  assert.equal(analyze([-3, 0, 1, 2, 5]).summary.above, 0);
  assert.equal(analyze([-3, 0, 1, 2, 5]).summary.below, 0);
  assert.equal(analyze([-4, 0, 1, 2, 6]).summary.above, 1);
  assert.equal(analyze([-4, 0, 1, 2, 6], { factor: 3 }).summary.above, 0);
});

test("all histogram settings match independent interval counts", () => {
  const scores = Array.from({ length: 1000 }, (_, i) => ((i * 37) % 113 - 50) / 10);
  for (const bins of binCounts) {
    const { histogram, sorted } = analyze(scores, { bins });
    for (const b of histogram)
      assert.equal(b.count, scores.filter(v => v >= b.from && (b.inclusive_end ? v <= b.to : v < b.to)).length);
    assert.equal(histogram.at(-1)!.cumulative_count, scores.length);
    for (let p = 0; p <= 100; p++) {
      const i = ((scores.length - 1) * p) / 100;
      const expected = sorted[Math.floor(i)] * (1 - i % 1) + sorted[Math.ceil(i)] * (i % 1);
      assert(Math.abs(percentile(sorted, p)! - expected) < 1e-10);
    }
  }
});
