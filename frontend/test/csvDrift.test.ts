import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { compareFields, driftExample, fieldCsv, filterFields, fingerprint } from "../lib/csvDrift.ts";

const inspect = (text: string, marker = "") => fingerprint(parseCsv(text), marker);
const [a, b] = driftExample.map(s => inspect(s, "NA"));

test("union and overlap distinguish header changes from observed changes", () => {
  const exact = compareFields(a, b, false, 0)!;
  assert.equal(exact.length, 7);
  assert.equal(filterFields(exact, "Review", "").length, 6);
  assert.equal(filterFields(exact, "Stable", "")[0].before?.field, "listed");
  const folded = compareFields(a, b, true, 0)!;
  assert.equal(folded.length, 6);
  assert.deepEqual(filterFields(folded, "Missing", "TEAM")[0].changes, ["Case", "Missing"]);
  assert.deepEqual(filterFields(folded, "Key lost", "").map(c => c.before?.field), ["id"]);
  assert.equal(filterFields(folded, "Type", "")[0].after?.types, "Number + Text");
  assert.equal(filterFields(exact, "Added", "region")[0].delta, null);
});

test("column reorderings are visible, ambiguous folding is refused", () => {
  const first = inspect("x,X\n1,2");
  const second = inspect("X,x\n2,1");
  assert.equal(compareFields(first, second, true, 0), null);
  assert.equal(compareFields(a, second, true, 0), null);
  assert.deepEqual(compareFields(first, second, false, 0)?.map(c => c.changes), [["Position"], ["Position"]]);
});

test("threshold comparison uses exact fractions with different sample sizes", () => {
  const first = inspect("f\n1\n2\n3\nNA", "NA");
  const second = inspect("f\nNA\n1", "NA");
  assert.deepEqual(compareFields(first, second, false, 25)![0].changes, []);
  assert.equal(compareFields(first, second, false, 24)![0].delta, 25);
  assert.deepEqual(compareFields(first, second, false, 24)![0].changes, ["Missing"]);
  assert.equal(compareFields(second, first, false, 0)![0].delta, -25);
});

test("nulls, padded identifiers, repeats and empty fields stay distinct", () => {
  const cols = inspect("id,x,y\n01,NA,yes\n01,NA,yes\n02,NA,YES", "NA");
  assert.deepEqual(cols.map(c => [c.types, c.missing, c.distinct, c.repeats]), [
    ["Text", 0, 2, 1], ["Empty", 3, 0, 0], ["Text", 0, 2, 1],
  ]);
  assert.equal(cols[0].repeats + cols[0].distinct + cols[0].missing, cols[0].rows);
});

test("exports exclude data and protect opt-in field names", () => {
  const previous = inspect("=unsafe,__proto__\nprivateRecord,2");
  const rows = compareFields(previous, a, false, 0)!;
  assert.doesNotMatch(fieldCsv(rows, false, "", false, 0), /unsafe|__proto__|privateRecord/);
  const named = fieldCsv(rows, true, "", false, 0);
  assert.match(named, /'=unsafe/);
  assert.doesNotMatch(named, /privateRecord/);
});
