import { test } from "node:test";
import assert from "node:assert/strict";
import { exploreSelection } from "../lib/platform/exploreSelection.ts";

const table = "cfb_team_summaries_weekly";
const older = `${table}_2025.csv`;
const newer = `${table}_2026.csv`;
const parquet = `${table}_2026.parquet`;
const assets = [older, newer, parquet].map(name => ({ name }));
const requested = { table: "", season: "" };

test("a default pick prefers the newest season's parquet", () => {
  const pick = exploreSelection(assets, requested);
  assert.equal(pick.table, table);
  assert.equal(pick.season, "2026");
  assert.deepEqual(pick.picked, [parquet]);
});

test("saved assets override prior dropdowns and preserve file formats and order", () => {
  const pick = exploreSelection(assets, { table: "drives", season: "2024" }, [newer, older]);
  assert.equal(pick.table, table);
  assert.equal(pick.season, "2026");
  assert.deepEqual(pick.picked, [newer, older]);
  assert.deepEqual(pick.missing, []);
});

test("a partially available bookmark cannot silently run a subset or default", () => {
  const pick = exploreSelection(assets.slice(1), requested, [older, newer]);
  assert.equal(pick.season, "2025");
  assert.deepEqual(pick.missing, [older]);
  assert.deepEqual(pick.picked, []);
});

test("a bookmark survives a cross-tag load and resolves to its unpartitioned file", () => {
  const name = "cfb_group_seasons.parquet";
  const previous = { table, season: "2026" };
  assert.deepEqual(exploreSelection([], previous, [name]).picked, []);
  const pick = exploreSelection([{ name }], previous, [name]);
  assert.equal(pick.table, "cfb_group_seasons");
  assert.equal(pick.season, "");
  assert.deepEqual(pick.picked, [name]);
});
