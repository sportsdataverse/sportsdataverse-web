import { test } from "node:test";
import assert from "node:assert/strict";
import { datasets, publicCatalog, searchCatalog } from "../lib/publicData.ts";
import { seasons } from "../content/publicSeasons.ts";

test("catalog matches approved fields, definitions, leagues and seasons", () => {
  assert.deepEqual(searchCatalog("2024 Rebounds", "").map(d => d.slug), ["nba-team-stats"]);
  assert.equal(searchCatalog("full_name", "MBB").length, 1);
  assert.equal(searchCatalog("2024", "MBB").length, 0);
  assert.equal(datasets.length, 4);
  for (const d of datasets) for (const r of d.releases) {
    assert.match(r.sha256, /^[a-f0-9]{64}$/);
    assert.ok(r.sample.length && r.sample.length <= 4);
    for (const row of r.sample) {
      assert.deepEqual(Object.keys(row), d.definitions.map(f => f.Field));
      assert.equal(row.season, r.year);
      assert.ok(Object.values(row).every(v => v !== undefined));
    }
  }
});

test("unapproved releases never change results and unexpected sample columns never leave the projection", () => {
  const denied = { ...seasons[0], tag: "private" };
  assert.deepEqual(publicCatalog([denied]), []);
  assert.deepEqual(publicCatalog([...seasons, denied]), datasets);
  const input = structuredClone(seasons);
  Object.assign(input[0].sample[0], { secret: true });
  assert.deepEqual(publicCatalog(input), datasets);
});
