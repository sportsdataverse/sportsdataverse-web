import assert from "node:assert/strict";
import { test } from "node:test";
import { availability, coverageCell } from "../lib/availability.ts";
import { datasets } from "../lib/publicData.ts";
import counts from "../content/publicCoverage.json" with { type: "json" };

test("coverage distinguishes zero, partial, complete and unknown", () => {
  assert.deepEqual(coverageCell(8, 10), { status: "Partial", percent: "80%", detail: "8 of 10 rows populated." });
  assert.equal(coverageCell(10, 10).status, "Complete");
  assert.equal(coverageCell(0, 10).status, "Missing");
  assert.equal(coverageCell(9999, 10000).percent, ">99.9%");
  for (const count of [undefined, NaN, -1, 0.1, 11]) assert.equal(coverageCell(count, 10).status, "Unknown");
  assert.equal(coverageCell(0, 0).status, "Unknown");
});

test("only measured, approved release fields and public seasons are visible", () => {
  const clean = availability(counts);
  const first = datasets[0].releases[0];
  const extra = { rows: first.rowCount, populated: { restricted: 10 } };
  assert.deepEqual(availability({ ...counts, hidden: extra }), clean);
  const replaced = availability({ [first.sha256]: extra });
  assert.ok(replaced.every(r => r.cells.every(c => c.status === "Unknown")));
  assert.ok(!JSON.stringify(replaced).includes("restricted"));
  const mismatch = availability({ [first.sha256]: { rows: 1, populated: { season: 1 } } });
  assert.ok(mismatch.every(r => r.cells.every(c => c.status === "Unknown")));
  const position = clean.find(r => r.slug === "mbb-rosters" && r.field === "position_abbreviation");
  assert.equal(position?.cells.find(c => c.year === 2025)?.status, "Partial");
  assert.equal(position?.cells.find(c => c.year === 2026)?.status, "Unknown");
  assert.equal(clean.flatMap(r => r.cells).filter(c => c.status !== "Unknown").length,
    datasets.reduce((n,d) => n + d.fields.length * d.releases.length, 0));
});
