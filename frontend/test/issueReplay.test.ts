import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { evaluateReplay, resolution, selectRows } from "../lib/issueReplay.ts";

const issue = { source: "release", filters: ["team=A"], season: 2026, sha256: "f".repeat(64) } as const;
const sheet = parseCsv("team,season,score\nA,2026,0.3\nB,2026,0.4\nA,2025,0.6\nA,2026,0.1");
const data = selectRows({ ...issue, filters: [...issue.filters] }, sheet, issue.sha256);

test("unsupported filters and changed checksums never confirm a reproduction", () => {
  const rule = { kind: "coverage", min: "3", max: "4" } as const;
  assert.equal(data.rows.length, 2);
  assert.equal(evaluateReplay(data, rule).outcome, "Reproduced");
  assert.equal(evaluateReplay(data, { ...rule, min: "2" }).outcome, "No longer observed");
  assert.equal(evaluateReplay(data, { ...rule, min: "" }).outcome, "Inconclusive");
  for (const [filters, hash] of [[["team=A", "missing=1"], issue.sha256], [["team=A"], "changed"]] as const) {
    const selected = selectRows({ ...issue, filters: [...filters] }, sheet, hash);
    assert.equal(selected.rows.length, 2);
    assert.equal(evaluateReplay(selected, rule).outcome, "Inconclusive");
    if (!selected.changed) assert.deepEqual(selected.unsupported, ["missing"]);
  }
});

test("the absolute tolerance is inclusive and requires explicit numeric values and units", () => {
  const rule = { kind: "value", field: "score", row: "1", expected: "0.2", tolerance: "0.1", unit: "points" } as const;
  assert.equal(evaluateReplay(data, rule).outcome, "No longer observed");
  assert.equal(evaluateReplay(data, { ...rule, tolerance: "0" }).outcome, "Reproduced");
  const large = { ...data, rows: [["A", "2026", "1000000000000000.125"]] };
  assert.equal(evaluateReplay(large, { ...rule, expected: "1e15", tolerance: "0.001" }).outcome, "Reproduced");
  assert.equal(evaluateReplay(large, { ...rule, expected: "1e15", tolerance: "0.125" }).outcome, "No longer observed");
  for (const patch of [{ unit: "" }, { tolerance: "-1" }, { expected: " " }, { row: "0" }, { expected: "NaN" }]) {
    assert.equal(evaluateReplay(data, { ...rule, ...patch }).outcome, "Inconclusive");
  }
});

test("order checking preserves duplicates, separates changed values and exports findings only", () => {
  const rule = { kind: "ordering", field: "score", order: "0.1\n0.3" } as const;
  const result = evaluateReplay(data, rule);
  assert.equal(result.outcome, "Reproduced");
  assert.equal(evaluateReplay(data, { ...rule, order: "0.1\n0.1" }).outcome, "Inconclusive");
  assert.equal(evaluateReplay(data, { ...rule, order: "0.3\n0.1" }).outcome, "No longer observed");
  assert.deepEqual(JSON.parse(resolution(result, "private file name")), {
    outcome: "Reproduced", finding: "Same values in a different order",
  });
});
