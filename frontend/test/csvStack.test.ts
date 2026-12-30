import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { sampleStack, stackCell, stackCsv, stackPlan, type StackOptions } from "../lib/csvStack.ts";

const pair = (left: string, right: string) => ({ left: parseCsv(left), right: parseCsv(right) });
const sample = pair(...sampleStack);
const base: StackOptions = { schema: "Exact", reverse: false, file: true, trace: true, repeats: "Keep all", omit: [] };

test("aligns by name in left order and accepts reordered, trimmed headers", () => {
  const sheets = pair("id,name\n01,Bo", " name, id\nLee,02");
  const result = stackCsv(sheets, base);
  assert.ok(result.csv);
  assert.equal(result.bytes, Buffer.byteLength(result.csv));
  assert.deepEqual(parseCsv(result.csv).headers, ["source_file", "source_row", "id", "name"]);
  assert.deepEqual(parseCsv(result.csv).rows, [["left", "1", "01", "Bo"], ["right", "1", "02", "Lee"]]);
  const reversed = stackCsv(sheets, { ...base, reverse: true, file: false, trace: false });
  assert.deepEqual(parseCsv(reversed.csv!).rows, [["02", "Lee"], ["01", "Bo"]]);
  const disjoint = pair("id\n03", "ID\n04");
  assert.match(stackCsv(disjoint, base).error!, /differ/);
  assert.match(stackCsv(disjoint, { ...base, schema: "Shared" }).error!, /Select/);
});

test("union distinguishes absent and empty fields in preview and treats both as blank in the CSV", () => {
  const union = { ...base, schema: "Union" as const };
  const result = stackCsv(sample, { ...union, repeats: "Require unique" });
  assert.match(result.error!, /Repeated/);
  assert.equal(result.csv, undefined);
  assert.equal(result.across, 1);
  assert.equal(result.within, 1);
  const report = stackCsv(sample, { ...union, repeats: "Keep first" });
  assert.ok(report.csv);
  assert.equal(stackCell(sample, report.records[1], report.fields[3]), "");
  assert.equal(stackCell(sample, report.records[3], report.fields[3]), null);
  assert.deepEqual(report.records[3].first, { file: "left", row: 2 });
  assert.deepEqual(parseCsv(report.csv).rows, [
    ["left", "1", "001", "North", "84", "Dover", ""],
    ["left", "2", "002", "South", "78", "", ""],
    ["right", "2", "003", "West", "91", "", "Morgan"],
    ["right", "3", "001", "North", "84", "", "Ari"],
  ]);
});

test("compares projected data with a nested reference across policies and file orders", () => {
  for (const reverse of [true, false]) for (const schema of ["Union", "Shared"] as const) {
    for (const omit of [[], ["coach", "city"]]) for (const repeats of ["Keep all", "Keep first"] as const) {
      const result = stackCsv(sample, { ...base, reverse, schema, omit, repeats });
      assert.ok(result.csv);
      const actual = parseCsv(result.csv);
      const fields = schema === "Shared" || omit.length ? ["id", "team", "score"] : ["id", "team", "score", "city", "coach"];
      const raw = (["left", "right"] as const).map(file => sample[file].rows.map((r, i) => [
        file, String(i + 1), ...fields.map(f => r[sample[file].headers.indexOf(f)] ?? ""),
      ]));
      const rows = (reverse ? raw.reverse() : raw).flat();
      const expected = rows.filter((row, i) => repeats === "Keep all" ||
        !rows.slice(0, i).some(prev => prev.slice(2).every((cell, k) => row[k + 2] === cell)));
      assert.deepEqual(actual.rows, expected);
      assert.equal(result.kept, expected.length);
    }
  }
});

test("protects literal and formula-like fields, handles prototype keys, preserves multiline text", () => {
  const sheets = pair("__proto__,=key,'=key\n001,\t@bad,\"a,\nb\"", "=key,'=key,__proto__\n'=A,=A,002");
  const result = stackCsv(sheets, { ...base, file: false, trace: false, repeats: "Require unique" });
  assert.ok(result.csv);
  assert.deepEqual(parseCsv(result.csv).headers, ["__proto__", "'=key", "''=key"]);
  assert.deepEqual(parseCsv(result.csv).rows, [["001", "'\t@bad", "a,\nb"], ["002", "''=A", "'=A"]]);
  const conflict = pair("source_file\n1", "source_file\n2");
  assert.match(stackCsv(conflict, base).error!, /source column/);
  assert.ok(stackCsv(conflict, { ...base, file: false }).csv);
  assert.equal(stackCsv(conflict, { ...base, omit: ["source_file"] }).csv, undefined);
});

test("fails closed on row, projection, encoded cell, header and download limits", () => {
  const repeat = "x\n" + "1\n".repeat(10001);
  const sheets = pair(repeat, repeat);
  assert.match(stackCsv(sheets, base).error!, /20,000 rows/);
  assert.equal(stackCsv(sheets, { ...base, repeats: "Keep first" }).kept, 1);
  const names = Array.from({ length: 100 }, (_, i) => "f" + i).join(",");
  const wide = names + "\n" + names;
  assert.match(stackCsv(pair(wide, wide), base).error!, /100 columns/);
  assert.ok(stackPlan(pair(wide, repeat), { ...base, schema: "Union" }).warnings.some(s => s.includes("400,000")));
  const many = "id,a,b,c,d,e,f,g,h,i\n" + "0,1,2,3,4,5,6,7,8,9\n".repeat(9000);
  assert.match(stackCsv(pair(many, many), base).error!, /200,000/);
  const big = "id\n" + ("☀".repeat(4000) + "\n").repeat(100);
  assert.match(stackCsv(pair(big, big), base).error!, /2 MiB/);
  const long = "x\n" + "=".repeat(16384);
  assert.match(stackCsv(pair(long, long), base).error!, /16,384/);
  const header = "+".repeat(120) + "\nx";
  assert.match(stackCsv(pair(header, header), base).error!, /120 characters/);
})
