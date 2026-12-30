import test from "node:test";
import assert from "node:assert/strict";
import {
  dictionary, directoryCsv, directoryPath, directoryResults, directorySelection, emptyDirectory,
  fieldOptions, schemaOverlap,
} from "../lib/fieldDirectory.ts";
import { datasets, license } from "../lib/publicData.ts";
import { SITE } from "../lib/metadata.ts";

test("each field and release maps back to its exact example, measurement and public file", () => {
  assert.equal(fieldOptions.field.length, 12);
  assert.equal(dictionary.length, 45);
  assert.equal(new Set(dictionary.map(r => r.source)).size, 9);
  for (const row of dictionary) {
    const d = datasets.find(d => d.slug === row.dataset)!;
    const r = d.releases.find(r => r.year === row.season)!;
    assert.ok(r.sample.some(example => example[row.field] === row.example));
    assert.equal(row.role === "Key component", d.keys.includes(row.field));
    assert.equal(row.sha256, r.sha256);
    assert.equal(row.source, r.url);
    assert.equal(row.total, r.rowCount);
    assert.equal(row.populated! + row.missing!, row.total);
    for (const path of [row.catalog, row.coverage, row.verify]) {
      const url = new URL(path, SITE);
      assert.equal(url.searchParams.get("dataset"), d.slug);
      assert.equal(url.searchParams.get("season"), String(r.year));
      if (path === row.coverage) assert.equal(url.searchParams.get("field"), row.field);
    }
  }
});

test("search handles words in different orders and case across names and definitions", () => {
  const names = (search: string) => [...new Set(directoryResults(emptyDirectory, search).map(r => r.field))];
  assert.deepEqual(names("  ScOrE HOME "), ["home_score"]);
  assert.deepEqual(names("away_score"), ["away_score"]);
  assert.deepEqual(names("neutral sites"), ["home_display_name"]);
  assert.deepEqual(names("points softball"), []);
});

test("combine exact filters and preserve known gaps without substituting another year", () => {
  const q = { ...emptyDirectory, status: "Partial", type: "Text", season: "2025" };
  const rows = directoryResults(q, "");
  assert.deepEqual(rows.map(r => [r.dataset, r.field, r.missing]), [
    ["mbb-rosters", "full_name", 2], ["mbb-rosters", "position_abbreviation", 14],
  ]);
  assert.equal(directoryResults({ ...q, role: "Key component" }, "")[0].field, "full_name");
  assert.equal(directoryResults({ ...q, field: "full_name", dataset: "nba-rosters" }, "").length, 0);
  assert.equal(directoryResults({ ...q, season: "2024" }, "").length, 0);
});

test("compare all dataset pairs in both directions, independent of filters", () => {
  for (const a of datasets) for (const b of datasets) {
    if (a === b) continue;
    const info = schemaOverlap(a, b, "");
    const reverse = schemaOverlap(b, a, "");
    assert.deepEqual(info.shared.toSorted(), reverse.shared.toSorted());
    assert.deepEqual(info.leftOnly, reverse.rightOnly);
    assert.equal(info.leftOnly.length + info.shared.length, a.fields.length);
    assert.ok(info.years.includes(2025));
    assert.deepEqual(info.years, reverse.years);
    if (a.league !== b.league) {
      assert.match(info.risk, /Different leagues/);
      assert.deepEqual(schemaOverlap(a, b, "2026").years, []);
      assert.match(schemaOverlap(a, b, "2026").risk, /No published/);
    } else if (info.shared.length === 1) assert.match(info.risk, /season alone/);
    else assert.match(info.risk, /multiply rows/);
  }
});

test("deep links round trip known options and reject repeated or unsupported inputs", () => {
  const view = { ...emptyDirectory, field: "full_name", season: "2025", dataset: "mbb-rosters",
    status: "Partial", type: "Text", role: "Key component", compare: "nba-rosters" };
  const path = directoryPath(view);
  assert.deepEqual(directorySelection(Object.fromEntries(new URL(path, SITE).searchParams)), view);
  assert.equal(directoryPath(emptyDirectory), "/data/fields");
  for (const invalid of [{ season: ["2025", "2024"] }, { field: "private" },
    { dataset: "__proto__" }, { type: "text" }, { compare: "nba-team-stats" },
    { dataset: "nba-schedule", compare: "nba-schedule" }]) assert.equal(directorySelection(invalid), null);
});

test("export preserves all filtered rows, field sources, attribution and link scope", () => {
  const rows = directoryResults({ ...emptyDirectory, season: "2025" }, "full_name");
  const lines = directoryCsv(rows).split("\r\n");
  assert.equal(lines.length, 3);
  for (const [i, row] of rows.entries()) {
    for (const s of [row.field, row.source, row.sha256, SITE + row.coverage, license, "ESPN via SportsDataverse"])
      assert.ok(lines[i + 1].includes(s));
  }
});
