import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { examplePivot, pivot, type PivotOptions } from "../lib/csvPivot.ts";

const opts: PivotOptions = { row: 0, column: 1, value: 2, marker: "NA", measure: "Mean",
  unique: false, strict: false, zero: true, sorted: false, skip: true };
function matrix(source: string, overrides: Partial<PivotOptions> = {}) {
  const report = pivot(parseCsv(source), { ...opts, ...overrides });
  if (!report.matrix) throw Error(report.error);
  return report;
}

test("pivots distinguish zero, absent pairs and nonnumeric measurements", () => {
  const r = matrix(examplePivot);
  assert.deepEqual(r.labels, ["2025","2024"]);
  assert.deepEqual(r.matrix.map(row => row.values), [[92,0],[null,0],[0,88]]);
  assert.deepEqual(r.stats, { used: 6, skipped: 1, removed: 0, collisions: 1, missingValues: 1, other: 0, absent: 2 });
  assert.equal(parseCsv(r.csv!).rows[1][1], "");
  assert.equal(matrix(examplePivot, { zero: false }).matrix[0].values[1], null);
  assert.equal(matrix(examplePivot, { strict: true }).csv, null);
  assert.match(pivot(parseCsv(examplePivot), { ...opts, skip: false }).error!, /lack labels/);
});

test("exact duplicates are omitted before testing pair uniqueness", () => {
  const data = "a,b,c\nA,1,1\n,1,3\nA,1,1\nA,2,2\nA,2,3";
  const r = matrix(data, { unique: true, strict: true });
  assert.equal(r.stats.removed, 1);
  assert.equal(r.stats.used, 3);
  assert.equal(r.stats.collisions, 1);
  assert.equal(r.csv, null);
  assert(matrix(data.slice(0, -6), { unique: true, strict: true }).csv);
});

test("a direct scan agrees with aggregate values, both axis directions and text order", () => {
  const data = "club,week,pts\nC,2,0\nA,1,4\nA,1,7\nC,2,003\nA,2,NA\nB,1,12\nC,2,-2\nC,2,5";
  for (const measure of ["Mean", "Median", "Sum", "Rows", "Other", "Missing"] as const) {
    for (const [row, column] of [[0,1],[1,0]]) {
      const { matrix: rows, labels } = matrix(data, { row, column, measure, sorted: true, zero: false });
      assert.deepEqual(labels, [...labels].sort());
      for (const r of rows) labels.forEach((label, i) => {
        const selected = parseCsv(data).rows.filter(x => x[row] === r.key && x[column] === label);
        const ns = selected.map(x => x[2]).filter(v => v !== "NA" && v !== "003").map(Number).sort((a,b) => a-b);
        const sum = ns.reduce((a,b) => a+b, 0), mid = ns.length / 2;
        const expected = {
          Rows: selected.length, Other: selected.filter(x => x[2] === "003").length,
          Missing: selected.filter(x => x[2] === "NA").length, Sum: ns.length ? sum : null,
          Mean: ns.length ? sum / ns.length : null,
          Median: ns.length ? (ns[Math.floor(mid)] + ns[Math.ceil(mid)-1]) / 2 : null,
        };
        assert.equal(r.values[i], selected.length ? expected[measure] : null);
      });
    }
  }
});

test("protected labels remain distinct even for prototype names and already escaped text", () => {
  const r = matrix("team,code,pts\n=cmd,+1,2\n'=cmd,'+1,4\n__proto__,constructor,-8");
  const output = parseCsv(r.csv!);
  assert.deepEqual(output.headers, ["team","'+1","''+1","constructor"]);
  assert.deepEqual(output.rows.map(x => x[0]), ["'=cmd","''=cmd","__proto__"]);
  assert.equal(output.rows[2][3], "-8");
});

test("reject unusable headers, missing axes and sparse expansions before allocation", () => {
  for (const label of ["team"," b","a".repeat(121),"NA"]) {
    assert(pivot(parseCsv("team,b,c\nA," + label + ",1"), opts).error);
  }
  assert(pivot(parseCsv(examplePivot), { ...opts, row: 1 }).error);
  assert(pivot(parseCsv(examplePivot), { ...opts, value: 1 }).error);
  for (const [count, width] of [[100,100],[2100,99]]) {
    const data = "a,b,c\n" + Array.from({length:count},(_,i) => i + "," + i%width + ",1").join("\n");
    assert(pivot(parseCsv(data), opts).error);
  }
});
