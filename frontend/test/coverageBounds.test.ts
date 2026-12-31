import assert from "node:assert/strict";
import test from "node:test";
import counts from "../content/publicCoverage.json" with { type: "json" };
import { availability } from "../lib/availability.ts";
import { coverageBounds } from "../lib/coverageBounds.ts";
import { allCoverage, coverageView } from "../lib/coverageView.ts";

const rows = availability(counts);
const scope = { ...allCoverage, dataset: "mbb-rosters", season: "2025" };

test("row overlap gives bounds per season and only over visible fields", () => {
  const { visible } = coverageView(rows, scope);
  const [all] = coverageBounds(visible);
  assert.deepEqual([all.min_gaps, all.max_gaps, all.min_complete, all.max_complete], [14, 16, 15207, 15209]);
  assert.equal(all.largest_fields, "position_abbreviation");
  const [single] = coverageBounds(coverageView(rows, { ...scope, field: "full_name" }).visible);
  assert.equal(single.min_gaps, 2);
  assert.equal(single.max_gaps, 2);
  const [missing] = coverageBounds(coverageView(rows, { ...scope, season: "2024" }).visible);
  assert.equal(missing.rows, null);
  assert.equal(missing.max_gaps, null);
});

test("ties and saturation retain valid bounds while an unmeasured field prevents an estimate", () => {
  const { visible } = coverageView(rows, scope);
  for (const row of visible) row.cells[0].missing = 10000;
  const [group] = coverageBounds(visible);
  assert.equal(group.min_complete, 0);
  assert.equal(group.largest_fields, group.fields);
  visible[0].cells[0].missing = null;
  assert.equal(coverageBounds(visible)[0].min_gaps, null);
  assert.deepEqual(coverageBounds([]), []);
});
