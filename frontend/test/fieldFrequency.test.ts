import test from "node:test";
import assert from "node:assert/strict";
import { countValues, valueReport } from "../lib/fieldFrequency.ts";

const counts = countValues(["01", "1", " 1", "1", "01", "", "NA"].map((raw, i) => ({
  raw, source: i + 1, type: !raw ? "Blank" : raw === "NA" ? "Null marker" : raw === "1" ? "Number" : "Text",
})));

test("counts preserve raw identity and exclude blanks and nulls", () => {
  assert.equal(counts.filled, 5);
  const report = valueReport(counts, "Most common", "Highest count", "All types");
  assert.equal(report.covered, 4);
  assert.deepEqual(report.rows.map(r => [r.first, r.last, r.share, r.cumulative]), [[1,5,"40.00%","40.00%"], [2,4,"40.00%","80.00%"]]);
  assert.ok(report.rows.every(r => !("raw" in r)));
});

test("type and count filters intersect without denominator drift", () => {
  const report = valueReport(counts, "Repeated", "Lowest count", "Number");
  assert.equal(report.rows[0].share, "40.00%");
  assert.equal(report.covered, 2);
  assert.equal(valueReport(counts, "Singletons", "First appearance", "All types").rows[0].first, 3);
  assert.equal(valueReport(counts, "All values", "Lowest count", "All types").rows[0].first, 3);
  assert.equal(valueReport(counts, "All values", "First appearance", "All types").rows[0].first, 1);
  assert.deepEqual(valueReport(countValues([]), "Most common", "Highest count", "All types"), { rows: [], covered: 0 });
});
