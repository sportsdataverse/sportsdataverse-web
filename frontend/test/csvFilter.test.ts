import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { scores } from "../lib/csvSummary.ts";
import { filterExport, filterRows, initial, reviewRows, type Criteria, type Rule } from "../lib/csvFilter.ts";

function run(text: string, rules: Rule[], options: Partial<Criteria> = {}) {
  const sheet = parseCsv(text);
  const report = filterRows(sheet, { ...initial, rules, ...options });
  if (!report.decisions) throw Error(report.error);
  return { report, sheet, kept: report.decisions.filter(r => r.keep).map(r => r.source) };
}

const rule = (op: Rule["op"], value = "", field = 0) => ({ op, value, field });

test("all, any, and inverse combine independent hits before changes", () => {
  const rules = [rule("At least", "95", 2), rule("Equals", "North")];
  const { report, kept } = run(scores, rules);
  assert.deepEqual(report.counts, [4, 3]);
  assert.deepEqual(kept, [1, 8]);
  assert.equal(report.decisions[0].matched, "1 2");
  assert.deepEqual(run(scores, rules, { mode: "Any" }).kept, [1, 3, 4, 6, 8]);
  assert.deepEqual(run(scores, rules, { mode: "Any", invert: true }).kept, [2, 5, 7]);
});

test("plain number comparisons preserve identifiers and skip missing values", () => {
  const text = "x\n-3\n0\n-1.3\n001\nNA\n \n1e2\n 2 \n9007199254740992";
  assert.deepEqual(run(text, [rule("At least", "-1.3"), rule("At most", "0")]).kept, [2, 3]);
  assert.deepEqual(run(text, [rule("At least", "0")], { trim: true }).kept, [2, 8]);
  assert.deepEqual(run(text, [rule("Equals", "001")]).kept, [4]);
  assert.deepEqual(run(text, [rule("Missing")], { marker: "NA" }).kept, [5, 6]);
  assert.deepEqual(run(text, [rule("Present")], { marker: "NA", invert: true }).kept, [5, 6]);
});

test("text patterns are literal and case and whitespace changes are optional", () => {
  const text = "x\n.*A\n .*a \nA.*\nNA";
  assert.deepEqual(run(text, [rule("Starts with", ".*")]).kept, [1]);
  assert.deepEqual(run(text, [rule("Ends with", "a")], { trim: true, fold: true, marker: "NA" }).kept, [1, 2]);
  assert.deepEqual(run(text, [rule("Contains", ".*")]).kept, [1, 2, 3]);
});

test("invalid settings cannot produce a selection", () => {
  for (const rules of [[], [rule("Contains", " ")], [rule("At most", "1e2")], [rule("Present", "", 3)], Array(5).fill(rule("Missing"))])
    assert.throws(() => run(scores, rules));
});

test("exports partition source order after edits and leave the audit anonymous", () => {
  const text = "=id,'=id\n001,=CMD\n002,\"a,b\"\n003,\"line\nbreak\"\n004,'=CMD";
  const { report, sheet } = run(text, [rule("Equals", "002")]);
  const edited = reviewRows(report, new Set([3]));
  const kept = parseCsv(filterExport(sheet, edited, "Kept").csv!);
  assert.deepEqual(kept.headers, ["'=id", "''=id"]);
  assert.deepEqual(kept.rows, sheet.rows.slice(1, 3));
  assert.deepEqual(parseCsv(filterExport(sheet, edited, "Rejected").csv!).rows, [["001", "'=CMD"], ["004", "''=CMD"]]);
  const log = filterExport(sheet, edited, "Decisions").csv!;
  assert.doesNotMatch(log, /CMD|id|002|line/);
  assert.equal(parseCsv(log).rows[2][3], "Manual");
  assert.equal(reviewRows(report, new Set())[2].decision, "Reject");
});

test("combined thresholds agree with direct scans of generated scores", () => {
  const values = Array.from({ length: 800 }, (_, i) => ((i * 73) % 181) - 90);
  const data = ["points", ...values].join("\n");
  for (const bound of [-70, 0, 7, 70, 90]) {
    const expected = values.flatMap((v, i) => v >= bound && v <= 72 ? [i + 1] : []);
    assert.deepEqual(run(data, [rule("At least", String(bound)), rule("At most", "72")]).kept, expected);
  }
});
