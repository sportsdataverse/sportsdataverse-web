import assert from "node:assert/strict";
import test from "node:test";
import { datasets } from "../lib/publicData.ts";
import { sampleComparison } from "../lib/catalogSample.ts";

test("sample comparisons respect selected years, distinct overlap and approved fields", () => {
  for (const d of datasets) {
    for (const a of d.releases) for (const b of d.releases) {
      const rows = sampleComparison(d, a, b);
      assert.deepEqual(rows.map(r => r.field), d.fields);
      assert.deepEqual(rows.filter(r => r.key_field).map(r => r.field).sort(), [...d.keys].sort());
      for (const r of rows) {
        assert.equal(r.before_only + r.shared, r.before_distinct);
        assert.equal(r.after_only + r.shared, r.after_distinct);
        assert.equal(r.after_sha256, b.sha256);
        if (a === b) assert.equal(r.before_only, 0);
      }
    }
  }
});

test("the archive sample guide distinguishes blanks from wrong types and invalid calendar dates", () => {
  const d = datasets.find(d => d.slug === "nba-schedule")!;
  const [a, b] = d.releases;
  const row = { ...b.sample[0], game_date: "2026-02-29", home_score: "0", away_score: 0, away_display_name: " " };
  const get = (field: string) => sampleComparison(d, a, { ...b, sample: [row, row] }).find(f => f.field === field)!;
  assert.equal(get("game_date").after_invalid, 2);
  assert.equal(get("home_score").review, true);
  assert.equal(get("away_score").after_distinct, 1);
  assert.equal(get("away_display_name").after_count, 0);
});
