import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { groupRows, rankGroups, scores, summaryCsv } from "../lib/csvSummary.ts";

const config = { group: 0, field: 2, marker: "NA", split: -1, unique: false };
const sheet = parseCsv(scores);
const groups = groupRows(sheet, config);

test("group aggregates preserve n, first appearance and ordered numeric statistics", () => {
  assert.deepEqual(groups[0], {
    id: 1, labels: ["North"], Rows: 3, Numeric: 3, Missing: 0, Other: 0,
    Mean: 96, Sum: 288, Median: 98, Minimum: 90, Maximum: 100,
  });
  assert.equal(groups[2].Missing, 1);
  const unique = groupRows(sheet, { ...config, unique: true });
  assert.equal(unique[1].Median, 93);
  assert.equal(unique[1].Rows, 2);
  assert.equal(groups[1].Median, 95);
  assert.deepEqual(rankGroups(groups, "Rows", 2, false).map(g => g.id), [1, 2]);
  assert.deepEqual(rankGroups(groups, "Mean", 0, true).map(g => g.id), [3, 2, 1]);
});

test("multiple keys keep delimiter collisions, blank groups and padded values distinct", () => {
  const split = groupRows(parseCsv("a,b,c\nA/B,C,001\nA,B/C,0\n,B,NA\n,B,  \nA,B/C,-2"), { ...config, split: 1 });
  assert.equal(split.length, 3);
  assert.equal(split[0].Other, 1);
  assert.equal(split[0].Sum, null);
  assert.equal(split[1].Mean, -1);
  assert.equal(split[2].Missing, 2);
  for (const asc of [true, false]) assert.equal(rankGroups(split, "Mean", 0, asc)[0].id, 2);
  assert.equal(rankGroups(split, "Mean", 3, false).length, 0);
});

test("summing mixed signs preserves small contributions", () => {
  const [g] = groupRows(parseCsv("a,b,c\nx,y,9007199254740991\nx,y,0.25\nx,y,-9007199254740991"), config);
  assert.equal(g.Sum, 0.25);
});

test("CSV uses JSON keys and protects user-provided field names", () => {
  const sample = parseCsv("=name,b,c\n@a,x,-3\n__proto__,x,1");
  const out = parseCsv(summaryCsv(groupRows(sample, config), sample.headers, config));
  assert.equal(out.rows[0][out.headers.indexOf("group_field")], "'=name");
  assert.equal(out.rows[0][out.headers.indexOf("group_json")], '["@a"]');
  assert.equal(out.rows[0][out.headers.indexOf("Sum")], "-3");
});
