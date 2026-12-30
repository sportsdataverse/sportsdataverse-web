import test from "node:test";
import assert from "node:assert/strict";
import { assets, limitPreview, previewSql } from "../lib/publicSql.ts";
import { sqlExamples, sqlExampleLink, sqlStart } from "../lib/sqlExamples.ts";

test("every preset and public file round trips without embedding SQL", () => {
  for (const { file } of assets) for (const preset of sqlExamples) {
    assert.match(previewSql(preset.sql), /LIMIT 250$/);
    const url = new URL(sqlExampleLink(file, preset.sql)!, "https://example.test");
    assert.equal(url.pathname, "/data/sql");
    assert.deepEqual([...url.searchParams.keys()], ["file", "example"]);
    assert.deepEqual(sqlStart(url.searchParams.get("file")!, url.searchParams.get("example")!),
      { file, example: preset, invalid: false });
  }
});

test("custom SQL, repeated keys and missing files cannot be shared as presets", () => {
  assert.equal(sqlExampleLink("2025.csv", "SELECT * FROM stats"), null);
  assert.equal(sqlExampleLink("other.csv", sqlExamples[0].sql), null);
  const initial = sqlStart();
  assert.equal(initial.invalid, false);
  for (const invalid of [sqlStart("2024.csv", "unknown"), sqlStart("2020.csv", "fields"),
    sqlStart(["2025.csv", "2025.csv"]), sqlStart(undefined, ["fields"]), sqlStart("", "")]) {
    assert.deepEqual(invalid, { ...initial, invalid: true });
  }
});

test("only a real extra row marks a truncated result and it never reaches the CSV", () => {
  assert.match(previewSql("SELECT * FROM stats", true), /LIMIT 251$/);
  assert.throws(() => previewSql("delete from stats", true));
  const full = Array.from({ length: 250 }, (_, i) => i);
  assert.deepEqual(limitPreview([]), { rows: [], truncated: false });
  assert.deepEqual(limitPreview(full), { rows: full, truncated: false });
  assert.deepEqual(limitPreview([...full, 999]), { rows: full, truncated: true });
});
