import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { groupBenchmarks, groupRows } from "../lib/csvSummary.ts";
import { csv } from "../lib/workspaceQuery.ts";

const sample = groupRows(parseCsv("name,v\nHidden,8\nHidden,12\nOther,10\nC,4\nC,NA\nD,NA"), {
  group: 0, field: 1, split: -1, unique: false, marker: "NA",
});
test("a large group total does not erase a fractional peer", () => {
  const groups = groupRows(parseCsv("name,v\nLarge,9007199254740991\nSmall,0.25"), {
    group: 0, field: 1, split: -1, unique: false, marker: "NA",
  });
  assert.equal(groupBenchmarks(groups).rows[0].peer_mean, 0.25);
});

test("group influence distinguishes weights and keeps tied ranks", () => {
  const b = groupBenchmarks(sample);
  assert.equal(b.typical, 8);
  assert.equal(b.pooled, 8.5);
  assert.deepEqual(b.rows.map(r => r.rank), [1,1,3]);
  assert.equal(b.rows[0].peer_mean, 7);
  assert.equal(b.rows[0].range, 4);
  assert.equal(b.rows[2].coverage_pct, 50);
  assert.equal(b.rows[2].influence, -1.5);
  assert.ok(!csv(b.rows).includes("Hidden"));
});
test("no peers or no numeric data are distinct from zero influence", () => {
  assert.equal(groupBenchmarks(sample.slice(2)).rows[0].peer_mean, null);
  assert.equal(groupBenchmarks(sample.slice(3)).pooled, null);
  assert.equal(groupBenchmarks(sample.slice(0,2)).rows[0].influence, 0);
});
