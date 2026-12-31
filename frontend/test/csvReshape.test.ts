import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { defaultRoles, reshapeCsv, reshapePlan, sampleWide, type ReshapeOptions } from "../lib/csvReshape.ts";

const sample = parseCsv(sampleWide);
const base: ReshapeOptions = {
  roles: ["Keep", "Keep", "Measure", "Measure", "Measure"], metric: "season", value: "points",
  marker: "NA", drop: true, trace: true, byField: true, alphabetical: false,
};

test("split labels apply to protected output and respect header collisions", () => {
  const sheet = parseCsv("id,points_=x,points_001\nA,2,3");
  const dimension = { name: "period", prefix: false, original: true, delimiter: "_" };
  const options: ReshapeOptions = { ...base, roles: ["Keep","Measure","Measure"], dimension };
  const text = reshapeCsv(sheet, options).csv!;
  const parsed = parseCsv(text);
  assert.deepEqual(parsed.rows[0], ["1","A","points","'=x","points_=x","2"]);
  assert.equal(parsed.rows[1][3],"001");
  assert.ok(reshapePlan(sheet, { ...options, dimension: { ...dimension, name: "id" } }).warnings.length);
});

test("reshaping counts missing values and preserves padded IDs and zero scores", () => {
  const plan = reshapePlan(sample, base);
  assert.equal(plan.gaps, 2);
  assert.deepEqual(plan.fields.map(f => f.blanks), [0, 1, 1]);
  const result = reshapeCsv(sample, base);
  assert.ok(result.csv);
  assert.equal(result.bytes, Buffer.byteLength(result.csv));
  const parsed = parseCsv(result.csv);
  assert.deepEqual(parsed.headers, ["source_row", "id", "team", "season", "points"]);
  assert.equal(parsed.rows.length, plan.rows);
  assert.deepEqual(parsed.rows.map(r => r[0]), ["1", "2", "3", "2", "3", "1", "3"]);
  assert.deepEqual(parsed.rows.at(-1), ["3", "003", "West", "points_2026", "0"]);
});

test("column order, missing markers and traversal match a direct reference", () => {
  const sheet = parseCsv("id,z,a,omit\nA,\"hello,\nworld\",NA,1\nB, NA, ,2\nC,0,-3,3");
  for (const drop of [false, true]) for (const byField of [false, true]) for (const alphabetical of [false, true]) {
    const options: ReshapeOptions = { ...base, trace: false, roles: ["Keep", "Measure", "Measure", "Omit"], drop, byField, alphabetical };
    const result = reshapeCsv(sheet, options);
    assert.ok(result.csv);
    const expected = sheet.rows.flatMap(([id, z, a]) => [[id, "z", z], [id, "a", a]])
      .filter(([, , v]) => !drop || (v !== " " && v !== "NA"))
      .sort((x, y) => {
        const order = (alphabetical ? 1 : -1) * x[1].localeCompare(y[1]);
        return byField ? order || x[0].localeCompare(y[0]) : x[0].localeCompare(y[0]) || order;
      }).map(([id, key, v]) => [id, key, v === "-3" ? "'-3" : v]);
    assert.deepEqual(parseCsv(result.csv).rows, expected);
    assert.equal(reshapePlan(sheet, options).rows, expected.length);
  }
});

test("rejects empty measures and invalid or duplicate headers", () => {
  assert.match(reshapeCsv(sample, { ...base, roles: sample.headers.map(() => "Omit") }).error!, /choose/i);
  for (const metric of ["", "  ", " points ", "id", "source_row", "x\ty", "=".repeat(120)]) {
    assert.equal(reshapeCsv(sample, { ...base, metric }).csv, undefined);
  }
  const empty = parseCsv("x\nNA");
  const options = { ...base, roles: defaultRoles(empty) };
  assert.match(reshapeCsv(empty, options).error!, /No values/);
  assert.equal(parseCsv(reshapeCsv(empty, { ...options, drop: false }).csv!).rows[0][2], "NA");
});

test("protects headers, measure names and values without merging literal apostrophes", () => {
  const sheet = parseCsv("=k,'=k,+a,'+a\n\t@start,'=A,\"=1,2\",'@stop");
  const out = parseCsv(reshapeCsv(sheet, { ...base, roles: base.roles.slice(0, 4) }).csv!);
  assert.deepEqual(out.headers, ["source_row", "'=k", "''=k", "season", "points"]);
  assert.deepEqual(out.rows, [
    ["1", "'\t@start", "''=A", "'+a", "'=1,2"],
    ["1", "'\t@start", "''=A", "''+a", "''@stop"],
  ]);
});

test("blocks expansion by row, column, cell, escaped field and UTF-8 byte budgets", () => {
  const rows = parseCsv("x,y\n" + "a,b\n".repeat(10001));
  assert.match(reshapeCsv(rows, { ...base, roles: ["Measure", "Measure"] }).error!, /20,000/);
  const head = Array.from({ length: 100 }, (_, i) => "f" + i).join(",");
  const wide = parseCsv(head + "\n" + (head + "\n").repeat(1800));
  assert.match(reshapeCsv(wide, { ...base, roles: wide.headers.map((_, i) => i ? "Keep" : "Measure") }).error!, /100 columns/);
  assert.match(reshapeCsv(wide, { ...base, roles: wide.headers.map((_, i) => i < 4 ? "Measure" : "Keep") }).error!, /200,000/);
  const big = parseCsv("id,x,y,z,w\n" + ("☀".repeat(10000) + ",a,b,c,d\n").repeat(20));
  assert.match(reshapeCsv(big, { ...base, roles: defaultRoles(big) }).error!, /2 MiB/);
  const long = parseCsv("value\n" + "=".repeat(16384));
  assert.match(reshapeCsv(long, { ...base, roles: defaultRoles(long) }).error!, /16,384/);
})
