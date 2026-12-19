import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { TREND_SPORTS } from "../content/trends.ts";
import { trendQueries } from "../lib/platform/trendQueries.ts";
import type { QueryResult } from "../lib/platform/duckdb.ts";
import { EMPTY_GRID } from "../lib/platform/viewState.ts";
import { presetsFor } from "../lib/platform/gridRegistry.ts";
import { keepPins, orderFor, originalRow, reconcileResult, togglePinned } from "../lib/platform/gridState.ts";

// DuckDB captures from sportsdataverse-data releases on 2026-12-18.
// NBA team_season_stats 2025+2026, CFB weekly summaries 2025 through week 14,
// plus each league's team_group_seasons and group_seasons parquet.
for (const key of ["nba", "cfb_team_summaries_weekly"]) {
  test(`replay ${key} league, team series and group membership`, async () => {
    const sport = TREND_SPORTS.find((s) => s.key === key)!;
    const { capture, teams, stat, seasonAssets } = JSON.parse(
      readFileSync(new URL(`./fixtures/${key}-trend.json`, import.meta.url), "utf8")
    ) as { capture: QueryResult[]; teams: string[]; stat: string; seasonAssets: string[] };
    const queries = trendQueries({
      sport, stat, seasonAssets, listAsset: seasonAssets.at(-1)!,
      lastWeek: 14, nameOf: null, proxyUrl: (_, asset) => asset,
    });
    const run = async (sql: string, limit = 500) => {
      const result = capture.shift();
      assert.ok(result && result.rowCount <= limit);
      assert.ok(sql.includes(seasonAssets.at(-1)!));
      return result;
    };
    const league = await queries.leagueRows(run);
    const wide = sport.format === "wide";
    const series = wide
      ? await queries.widePoints(run, teams, stat + "_rank", league.of)
      : await queries.longPoints(run, teams);
    assert.equal(league.rows.length, wide ? 14 : 2);
    assert.equal(series.size, 2);
    if (wide) {
      assert.equal(series.get("Akron")![0].value, 0.21551724137931033);
      assert.equal(series.get("Akron")![0].rank, "#89 of 93");
    } else {
      assert.equal(series.get("Atlanta Hawks")![0].display, "44.5");
    }
    const groups = await queries.groupRows(run);
    assert.equal(groups.length, wide ? 11 : 2);
    assert.equal(new Set(groups.flatMap((g) => g.teams)).size, wide ? 136 : 30);
    assert.equal(capture.length, 0);
  });
}

test("week 5 CFB rows keep pins by id and selection by original index", () => {
  const cols = ["team_id", "pos_team"];
  const rows = [["2005", "Air Force"], ["2006", "Akron"], ["333", "Alabama"]];
  const pin = togglePinned({ col: "team_id", keys: [] }, rows[1][0], rows[1][1]).pins;
  const reversed = rows.map((row, orig) => ({ row, orig })).reverse();
  assert.deepEqual(keepPins(pin, cols, reversed.map((r) => r.row)), pin);
  assert.equal(originalRow(reversed, 0), 2);
  assert.equal(originalRow(reversed, null), null);
  assert.deepEqual(keepPins(pin, cols, rows.slice(2)).keys, []);
  assert.deepEqual(togglePinned(pin, "2006", "Akron").pins.keys, []);
});


test("all seven CFB presets preserve the frozen column and drop no siblings", () => {
  const columns: string[] = JSON.parse(
    readFileSync(new URL("./fixtures/cfb-team_summaries-2025-columns.json", import.meta.url), "utf8")
  );
  const presets = presetsFor(columns);
  assert.equal(presets.length, 7);
  for (const preset of presets) {
    const indices = orderFor(columns, presets, preset.family);
    const names = indices.map((i) => columns[i]);
    assert.deepEqual(names, ["pos_team", ...preset.columns]);
    assert.equal(new Set(indices).size, indices.length);
  }
});

test("CFB result changes preserve sort by name and announce every dropped setting", () => {
  const previous = ["team_id", "pos_team", "EPAplay_off", "EPAplay_def"];
  const columns = ["pos_team", "team_id"];
  const rows = [["Air Force", "2005"], ["Alabama", "333"]];
  const pins = { col: "team_id", keys: ["2006", "333"] };
  const view = { ...EMPTY_GRID, preset: "efficiency", sort: { col: 1, dir: "asc" as const } };
  const result = reconcileResult(previous, columns, rows, view, pins);
  assert.deepEqual(result.schema?.sort, { col: 0, dir: "asc" });
  assert.equal(result.schema?.preset, null);
  assert.deepEqual(result.pins.keys, ["333"]);
  assert.match(result.notice, /1 pinned row.*no efficiency preset/);
  assert.equal(reconcileResult(columns, columns, rows, view, pins).schema, null);
});
