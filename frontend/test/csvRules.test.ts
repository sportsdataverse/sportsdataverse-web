import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import {
  validateRows, examples, issuesCsv, readRules, ruleIssue, type Rule, type RuleSet,
} from "../lib/csvRules.ts";

const sheet = parseCsv(examples);
function rule(field: string, check: Rule["check"], value = ""): Rule {
  return { field, check, value };
}
const settings: RuleSet = { version: 1, marker: "NA", rules: [
  rule("id", "Unique"), rule("id", "Required"), rule("score", "Minimum", "0"),
  rule("score", "Required"), rule("date", "Date"), rule("home", "Boolean"),
] };

test("reports all causes once per row and counts both copies of a duplicate", () => {
  const result = validateRows(sheet, settings);
  assert.deepEqual(result, {
    counts: [2, 1, 1, 1, 1, 1], passed: 2, issues: [
      { row: 2, ids: [1, 3, 5] }, { row: 3, ids: [1, 4, 6] }, { row: 4, ids: [2] },
    ],
  });
});

test("only required checks flag blanks and the exact null marker", () => {
  const data = parseCsv("value\n \nNA\nna\nNA\n001\n1");
  const rules = [rule("value", "Required"), rule("value", "Unique"), rule("value", "Integer"), rule("value", "Width", "3")];
  const result = validateRows(data, { ...settings, rules });
  assert.deepEqual(result.counts, [3, 0, 2, 2]);
});

test("plain number and integer checks distinguish decimals, unsafe integers and padded IDs", () => {
  const data = parseCsv("v\n01\n3.4\n4.0\n-12\n1e3\n9007199254740992\n3\n 4");
  const rules = [rule("v", "Number"), rule("v", "Integer"), rule("v", "Minimum", "3"), rule("v", "Maximum", "4")];
  const { counts } = validateRows(data, { ...settings, rules });
  assert.deepEqual(counts, [4, 6, 5, 4]);
});

test("date validation checks calendar days and boolean validation ignores letter case", () => {
  const data = parseCsv("d,b\n2024-02-29,TRUE\n2023-02-29,False\n2025-04-31,yes\n2020-2-02,1\n2024-12-31, true");
  const result = validateRows(data, { ...settings, rules: [rule("d", "Date"), rule("b", "Boolean")] });
  assert.deepEqual(result.counts, [3, 3]);
});

test("allowed values preserve spacing, Unicode width counts code points", () => {
  const data = parseCsv("v\nA\na\n A\n𐐀");
  const result = validateRows(data, { ...settings, rules: [rule("v", "One of", "A\n A"), rule("v", "Width", "1")] });
  assert.deepEqual(result.counts, [2, 1]);
});

test("settings reject missing fields, duplicate checks and inconsistent bounds", () => {
  const min = rule("score", "Minimum", "2");
  for (const rules of [[min, min], [min, rule("score", "Maximum", "1")], [rule("other", "Unique")],
    [rule("id", "Width", "2.5")], [rule("id", "Required", "bad")], [rule("id", "One of", "a\n")],
    [rule("score", "Minimum", "NaN")], [rule("id", "Width", "0")]])
    assert.ok(ruleIssue(rules, sheet.headers));
  assert.equal(ruleIssue([min, rule("score", "Maximum", "2")], sheet.headers), undefined);
});

test("saved rules survive header reordering and never execute imported instructions", async () => {
  const load = (data: unknown) => readRules(new File([JSON.stringify(data)], "rules.json"), [...sheet.headers].reverse());
  assert.deepEqual(await load(settings), settings);
  const reordered = parseCsv("home,date,score,id\nfalse,2025-02-29,-1,002");
  assert.deepEqual(validateRows(reordered, settings).issues, [{ row: 1, ids: [3,5] }]);
  for (const data of [null, { ...settings, version: 2 }, { ...settings, marker: "?" }, { ...settings, url: "invalid" },
    { ...settings, rules: [] }, { ...settings, rules: Array(11).fill(rule("score", "Number")) },
    { ...settings, rules: [rule("unknown", "Required")] }, { ...settings, rules: [{ field: "id", check: "code", value: "x" }] },
    { ...settings, rules: [rule("id", "One of", "a".repeat(241))] }])
    await assert.rejects(load(data));
  for (const file of [new File(["{"], "a.json"), new File(["x".repeat(32769)], "big.json"),
    new File([new Uint8Array([255])], "bad.json"), new File(["{}"], "x.csv")])
    await assert.rejects(readRules(file, sheet.headers));
});

test("a filtered issue report uses rule and column numbers without exposing private text", () => {
  const data = parseCsv("=secret\n@private\n@private");
  const rules = [rule("=secret", "Unique"), rule("=secret", "Number")];
  const { issues } = validateRows(data, { ...settings, rules });
  const text = issuesCsv(issues.slice(1), data, rules);
  assert.doesNotMatch(text, /secret|private/);
  assert.deepEqual(parseCsv(text).rows, [["2", "2", "R1 C1 Unique | R2 C1 Number"]]);
});

test("full size file with ten rules remains bounded by the input row count", () => {
  const data = parseCsv("a,b,c,d,e,f,g,h,i,j\n" + "X,X,X,X,X,X,X,X,X,X\n".repeat(20000));
  const rules = data.headers.map(field => rule(field, "Unique"));
  const result = validateRows(data, { ...settings, rules });
  assert.equal(result.issues.length, 20000);
  assert.ok(result.issues.every(issue => issue.ids.length === 10));
});
