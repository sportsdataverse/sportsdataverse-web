import assert from "node:assert/strict";
import test from "node:test";
import { createTable } from "@sportsdataverse/sdvtables";
import { inspectColumn } from "../lib/columnInspection.ts";
import { columnLabel, resultTable } from "../lib/resultTable.ts";
import { csv, resultColumns, workspaceCsv, type Row } from "../lib/workspaceQuery.ts";

test("workspace columns and CSV use one first-seen order, including late numeric labels", () => {
  const rows = [{}, { name: "Jamie" }, { 7: "x", name: "A", points: 0 }];
  assert.deepEqual(resultColumns(rows).keys, ["name", "7", "points"]);
  const result = resultTable(rows, false, false, true)!;
  assert.deepEqual(result.spec.columns.map(c => c.label), ["name", "7", "points"]);
  assert.equal(result.rows[0].c1, null);
  assert.equal(result.rows[2].c2, "0");
  assert.equal(workspaceCsv(rows), '"name","7","points"\r\n"","",""\r\n"Jamie","",""\r\n"A","x","0"');
  assert.equal(resultTable(rows), null);
  assert.equal(csv(rows.slice(1)), '"name"\r\n"Jamie"\r\n"A"');
  assert.equal(workspaceCsv([]), "");
});

test("citation labels are collision-free and source row numbers survive sorting", () => {
  const rows = [{ id: 1, "Source row": 3 }, { id: 2, "Source row #": 0, 7: "late" }];
  const model = resultTable(rows, false, true, true)!;
  const names = ["Source row # #", "id", "Source row", "7", "Source row #"];
  assert.deepEqual(model.spec.columns.map(c => c.label), names);
  const table = createTable(model.spec, model.rows);
  table.setSort("c0", "desc");
  assert.equal(table.rows[0].source, 2);
  const lines = workspaceCsv(rows, true).split("\r\n");
  assert.equal(lines[0], names.map(n => JSON.stringify(n)).join(","));
  assert.equal(lines[1], '"1","1","3","",""');
  assert.equal(lines[2], '"2","2","","late","0"');
});

test("inherited cells cannot fill holes in the grid, export or profile", () => {
  const rows = [JSON.parse('{"constructor":"A","__proto__":"B","toString":"C"}'), Object.create({ toString: "hidden" })];
  const model = resultTable(rows, false, false, true)!;
  assert.equal(model.rows[0].c1, "B");
  for (const key of ["c0", "c1", "c2"] as const) assert.equal(model.rows[1][key], null);
  assert.equal(workspaceCsv(rows), '"constructor","__proto__","toString"\r\n"A","B","C"\r\n"","",""');
  assert.equal(inspectColumn(rows, "constructor").counts.Absent, 1);
});

test("CSV quotes headers, commas, line breaks and text formulas while preserving true negatives", () => {
  const rows = [{ "=label": " \t+2", n: -2 }, { n: 0, 'a"b': 'A,\n"B"', extra: "@name", nested: [1] }];
  assert.equal(workspaceCsv(rows), '"\'=label","n","a""b","extra","nested"\r\n"\' \t+2","-2","","",""\r\n"","0","A,\n""B""","\'@name","[1]"');
});

test("zero, false, blanks, nested data, null and absent cells have separate meanings", () => {
  const rows: Row[] = [{}, { x: null }, { x: " \n" }, { x: 0 }, { x: false }, { x: [1] }, { x: NaN }, { x: "0" }];
  const s = inspectColumn(rows, "x");
  assert.deepEqual(s.counts, { Absent: 1, Null: 1, Blank: 1, Number: 1, Text: 1, Boolean: 1, Nested: 1, Invalid: 1 });
  assert.deepEqual(s.types, ["Number", "Text", "Boolean", "Nested"]);
  assert.equal(s.filled, 4);
  assert.equal(s.missing, 3);
  assert.equal(s.scalarCount, 3);
  assert.equal(s.distinct, 3);
  assert.equal(s.unique, false);
  assert.deepEqual(s.numeric, { n: 1, min: 0, median: 0, max: 0 });
  assert.deepEqual(s.entries.filter(r => r.missing).map(r => r.source), [1, 2, 3]);
  assert.deepEqual(s.entries.map(r => r.sample), [null, null, null, "0", "false", null, null, '"0"']);
});

const inspect = (...values: unknown[]) => inspectColumn(values.map(value => ({value})), "value");

test("only one consistent type with complete distinct keys qualifies on this page", () => {
  for (const values of [[], ["a", null], ["a", ""], ["a", "a"], [1, "1"], [{}, {}], [Infinity]]) {
    assert.equal(inspect(...values).unique, false);
  }
  assert.equal(inspect(0, -1, 2).unique, true);
  assert.equal(inspect("A", "a", "a ", "012", "12").unique, true);
  assert.equal(inspect(false, true).unique, true);
});

test("repeated groups retain all original positions and the first position of each collision", () => {
  const s = inspect("1", "2", 1, "1", "2", "2", 3);
  assert.equal(s.repeats, 2);
  assert.equal(s.distinct, 4);
  assert.deepEqual(s.entries.map(r => r.repeated), [1, 2, null, 1, 2, 2, null]);
  assert.deepEqual(s.entries.map(r => r.source), [1, 2, 3, 4, 5, 6, 7]);
});

test("median handles even and odd samples, numeric strings, nonfinite data and extreme numbers", () => {
  assert.equal(inspect(null, "5", Infinity, "x").numeric, null);
  assert.deepEqual(inspect(-2, 10, 0, "5", null, 5).numeric, { n: 4, min: -2, median: 2.5, max: 10 });
  assert.equal(inspect(9, 5, -2).numeric?.median, 5);
  assert.equal(inspect(Number.MAX_VALUE, Number.MAX_VALUE).numeric?.median, Number.MAX_VALUE);
  assert.equal(inspect(-Number.MAX_VALUE, Number.MAX_VALUE).numeric?.median, 0);
});

test("no source fields mean no columns or CSV, even with approved evidence", () => {
  assert.equal(workspaceCsv([{}, {}]), "");
  assert.equal(workspaceCsv([{}, {}], true), "");
  assert.equal(resultTable([{}, {}], false, true, true), null);
});

test("column selectors and headers keep padded names distinct", () => {
  const columns = ["id", " id ", "", '""', '" id "', "a b", "a  b"];
  const labels = columns.map(columnLabel);
  assert.equal(new Set(labels).size, columns.length);
  const row = Object.fromEntries(columns.map((key, i) => [key, i]));
  assert.deepEqual(resultTable([row], false, false, true)!.spec.columns.map(c => c.label), labels);
  for (const [i, key] of columns.entries()) assert.equal(inspectColumn([row], key).numeric?.min, i);
});

test("formula guards keep spreadsheet headers distinct from literal apostrophes", () => {
  const row = { "=pts": 1, "'=pts": 2, "''=pts": 3 };
  const [header] = workspaceCsv([row]).split("\r\n");
  assert.equal(new Set(header.split(",")).size, 3);
});

test("identifier checks flag ambiguous integer precision even on distinct numbers", () => {
  const ids = inspect(1, 2 ** 54);
  assert.equal(ids.unique, false);
  assert.equal(ids.unsafeIds, true);
  assert.equal(inspect("1", String(2 ** 54)).unique, true);
});
