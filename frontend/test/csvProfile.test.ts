import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, practiceCsv, profileColumn, profileCsv, readCsv } from "../lib/csvProfile.ts";

test("BOM, quoted commas, escapes, embedded lines and a final blank retain their positions", () => {
  const sheet = parseCsv('\ufeffid,"label, team",score\r\n001,"One ""A""\r\nTwo",12\r\n002,Other,');
  assert.deepEqual(sheet.headers, ["id", "label, team", "score"]);
  assert.deepEqual(sheet.rows, [["001", 'One "A"\r\nTwo', "12"], ["002", "Other", ""]]);
  assert.deepEqual(parseCsv('a\n""').rows, [[""]]);
  assert.deepEqual(parseCsv('a\rb\rc\r').rows, [["b"], ["c"]]);
});

test("file checks reject invalid UTF-8, empty and oversized input", async () => {
  await assert.rejects(readCsv(new File([], "empty.csv")), /nonempty/);
  await assert.rejects(readCsv(new File(["data"], "wrong.txt")), /nonempty/);
  await assert.rejects(readCsv(new File([new Uint8Array(2097153)], "huge.csv")), /2 MiB/);
  await assert.rejects(readCsv(new File([new Uint8Array([255])], "bad.csv")), /UTF-8/);
  assert.equal(await readCsv(new File(["a\n1"], "file.CSV")), "a\n1");
});

test("malformed records and excessive cells fail without disclosing file contents", () => {
  for (const text of ["a", "a,a\n1,2", "a, a \n1,2", ",b\n1,2", "x\n\0", 'a\n"x', 'a\n"x"z', 'a\nz"x"'])
    assert.throws(() => parseCsv(text));
  assert.throws(() => parseCsv("a,b\n1,2\nsecret"), /^Error: Data row 2 has 1 cells. Expected 2\.$/);
  assert.throws(() => parseCsv("x\n" + "a".repeat(16385)), /16,384/);
  assert.throws(() => parseCsv("x\n" + "a\n".repeat(20001)), /20,000/);
  assert.throws(() => parseCsv(",".repeat(100)), /100 columns/);
  const columns = Array.from({ length: 100 }, (_, i) => String(i)).join(",") + "\n";
  assert.throws(() => parseCsv(columns.repeat(2002)), /200,000/);
});

test("missing markers are exact, excluded from repeats and recomputed across mixed columns", () => {
  const sheet = parseCsv(practiceCsv);
  assert.equal(sheet.duplicates, 1);
  const { records, summary } = profileColumn(sheet, 2, "NA");
  assert.deepEqual(summary, {
    field: "score", type: "Number", rows: 5, blank: 1, nulls: 1, missing: 2, filled: 3, distinct: 2,
    repeats: 1, unique: false, numeric: 3, minimum: 88, median: 92, maximum: 92,
  });
  assert.equal(records[4].prior, 2);
  assert.equal(records[4].duplicate, 2);
  assert.equal(profileColumn(sheet, 2, "").summary.type, "Number + Text");
  const mixed = profileColumn(parseCsv("a\n  \nNA\nNA\nna\n NA\ntrue\n1\n-2"), 0, "NA");
  assert.equal(mixed.summary.missing, 3);
  assert.equal(mixed.summary.repeats, 0);
  assert.equal(mixed.summary.median, -0.5);
  assert.equal(mixed.summary.type, "Text + Boolean + Number");
});

test("preserve exact identifiers, zeros, wide integers and literal special headers", () => {
  const sheet = parseCsv("__proto__\n000\n0\n9007199254740993\n0.0\n0 ");
  const { summary, records } = profileColumn(sheet, 0, "");
  assert.equal(summary.unique, true);
  assert.equal(summary.median, 0);
  assert.deepEqual(records.map(r => r.type), ["Text", "Number", "Text", "Number", "Text"]);
  const empty = profileColumn(parseCsv("field\n\n"), 0, "").summary;
  assert.equal(empty.type, "Empty");
  assert.equal(empty.median, null);
  assert.equal(empty.unique, false);
});

test("summary export protects formula names, separates column positions and omits raw strings", () => {
  const text = profileCsv(parseCsv('=a,"+b",@c,-d\nprivate,ok,internal,1\nprivate,ok,internal,1'), "");
  assert.equal(text.split("\r\n").length, 5);
  assert.doesNotMatch(text, /private|internal/);
  for (const header of ["=a", "+b", "@c", "-d"]) assert.ok(text.includes('"' + "'" + header + '"'));
});
