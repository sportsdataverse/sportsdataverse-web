import assert from "node:assert/strict";
import test from "node:test";
import { records } from "../lib/publicLookup.ts";
import { clubs, restCsv, restFilters, restReport, restTotals } from "../lib/restReport.ts";

test("rest inputs are restricted to dated, final NBA club games with one game per club per day", () => {
  assert.equal(clubs.length, 30);
  const seen = new Set<string>();
  for (const game of records) {
    if (game.kind !== "Game" || !game.teams.some(name => clubs.includes(name))) continue;
    assert.ok(game.date && game.scores?.length === 2);
    assert.equal(new Date(game.date).toISOString().slice(0, 10), game.date);
    for (const team of game.teams) {
      assert.ok(clubs.includes(team));
      const key = team + game.date;
      assert.ok(!seen.has(key));
      seen.add(key);
    }
  }
  assert.equal(seen.size, 7924);
});

test("a season starts without a known break and windows include only the current and preceding days", () => {
  const { rows, peak } = restReport({})!;
  assert.equal(rows.length, 93);
  assert.equal(rows[0].daysOff, null);
  assert.equal(rows[1].daysOff, 1);
  assert.equal(rows[1].opponentDaysOff, null);
  assert.equal(rows[1].diff, null);
  assert.equal(rows[2].run, 2);
  assert.equal(rows[2].inFour, 2);
  assert.equal(rows[2].inSix, 3);
  assert.equal(peak?.date, "2024-12-07");
  assert.equal(peak?.inSeven, 5);
  assert.equal(peak?.rest, "Back-to-back");
  assert.equal(peak?.edge, "Less rest");
  assert.equal(peak?.margin, -6);
  for (const [key, options] of Object.entries({rest: restFilters.rest, edge: restFilters.edge})) {
    const windows = options.map(value => restReport({ [key]: value })!.rows);
    assert.equal(windows.flat().length, rows.length);
    assert.equal(new Set(windows.flat().map(g => g.ref)).size, rows.length);
  }
});

test("opponent, designation and workload filters preserve each team's full prior schedule", () => {
  const query = { team: "Oklahoma City Thunder", opponent: "Indiana Pacers", side: "Home", edge: "More rest" };
  const { rows } = restReport(query)!;
  assert.equal(rows.length, 1);
  const [g] = rows;
  assert.deepEqual([g.date, g.daysOff, g.opponentDaysOff, g.diff], ["2025-06-05", 7, 4, 3]);
  assert.deepEqual(restTotals(rows), { games: 1, wins: 0, losses: 1, ties: 0, mean: -1 });
  const reversed = restReport({ team: query.opponent, opponent: query.team, side: "Away", edge: "Less rest" })!.rows[0];
  assert.deepEqual([reversed.ref, reversed.margin, reversed.diff], [g.ref, 1, -3]);
  const all = restReport({})!.rows;
  for (const load of restFilters.load) {
    assert.deepEqual(restReport({ load })!.rows,
      all.filter(game => load === "Three in four" ? game.inFour >= 3 : game.inSix >= 4));
  }
});

test("paired downloads trace both games, excluding openers and repeated detail parameters", () => {
  const r=restReport({rest:"Back-to-back"})!;
  assert.equal(r.comparison.pairs.length,13);
  const file=restCsv(new URLSearchParams("rest=Back-to-back&detail=pairs"))!;
  assert.equal(file.split("\r\n").length,14);
  assert.ok(file.includes(r.source.sha256) && file.includes(r.comparison.pairs[0].before.ref));
  assert.equal(restCsv(new URLSearchParams("rest=Unknown&detail=pairs")),null);
  assert.equal(restCsv(new URLSearchParams("detail=pairs&detail=pairs")),null);
});

test("exports include all filtered pages but never user text or unsupported selections", () => {
  const params = new URLSearchParams("rest=Back-to-back&page=2&q=evil");
  const raw = restCsv(params)!;
  assert.equal(raw.split("\r\n").length, 14);
  assert.match(raw, /ESPN via SportsDataverse/);
  assert.match(raw, /nba_schedule_2025.csv/);
  assert.doesNotMatch(raw, /evil/);
  for (const text of ["team=Boston", "team=Team+Stars", "season=2023", "opponent=Boston+Celtics",
    "edge=unknown", "season=2024&season=2026", "rest=Unknown&load=Three+in+four"]) {
    assert.equal(restCsv(new URLSearchParams(text)), null);
  }
  assert.equal(restReport({ season: ["2024", "2026"] }), null);
});
