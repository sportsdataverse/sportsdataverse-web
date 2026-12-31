import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { attribute } from "../lib/changeAttribution.ts";

const left = parseCsv("id,group,date,score,note\n1,A,2026/1/1,1,\n1,B,2026-01-01,2,old\n2,B,2026-01-01,1.2,\n3,B,,,\n4,C,,,");
const right = parseCsv("id,group,date,score,note\n1,A,2026-01-01,1,\n1,B,2026-01-01,2,\n2,B,2026-01-01,1.21,\n3,B,,,new\n5,C,,,");

test("composite keys isolate collisions, revisions and source-only rows", () => {
  assert.equal(attribute(left, right, 0, 0, "", "").counts.Ambiguous, 4);
  const r = attribute(left, right, 0, 0, "group", "group");
  assert.equal(r.counts.Added, 1);
  assert.equal(r.counts.Removed, 1);
  assert.equal(r.counts.Changed, 4);
  assert.deepEqual(r.groups[0], { label: "B", pairs: 3, revised: 3 });
  assert.deepEqual(r.single[0], { field: "note", rows: [2,4] });
  assert.equal(r.populated, 1);
  assert.equal(r.newlyBlank, 1);
  assert.equal(r.formatting, 1);
  assert.deepEqual(r.hidden, [0,1,1,1]);
});

test("incomplete tuples stay missing and unmatched dates stay distinct", () => {
  const before = parseCsv("id,x,date\n1,,a\n2,A,2026/02/30");
  const after = parseCsv("id,x,date\n1,,b\n2,A,2026-03-02");
  const r = attribute(before, after, 0, 0, "x", "");
  assert.equal(r.counts["Missing key"], 2);
  assert.equal(r.formatting, 0);
  assert.equal(r.groups[0].pairs, 1);
});
