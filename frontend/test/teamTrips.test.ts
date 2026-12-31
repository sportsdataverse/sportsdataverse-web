import assert from "node:assert/strict";
import test from "node:test";
import { teamTrips, tripsCsv } from "../lib/teamTrips.ts";
import { leagueSample, years } from "../lib/standings.ts";
import { sqlTeams } from "../lib/sqlTeams.ts";

test("paired runs preserve sorted evidence, reject invalid positions and withhold empty exports", () => {
  const r = teamTrips({ side: "Home", min: "3", pause: "3", order: "Longest", position: "3" })!;
  assert.equal(r.starts.count, 4);
  assert.deepEqual(r.paired.pairs.map(p => p.later), r.rows.map(row => row.games[2]));
  const games = tripsCsv(r.query({ detail: "games" }))!.split("\r\n");
  assert.deepEqual(games.slice(1, 4).map(line => line.split(",")[2]), ['"1"', '"2"', '"3"']);
  const csv = tripsCsv(r.query({ detail: "pairs" }))!.split("\r\n");
  assert.ok(csv[0].includes("comparison_position"));
  assert.equal(csv.length, 5);
  assert.ok(csv[1].includes("record=" + r.rows[0].games[2].ref));
  assert.ok(csv[1].includes(r.source.sha256));
  assert.equal(tripsCsv(new URLSearchParams("detail=pairs&position=7")), null);
  assert.equal(teamTrips({ position: "1" }), null);
  assert.equal(teamTrips({ position: ["2", "3"] }), null);
});

test("away runs split on a home game and compare only multi-game openers and closers", () => {
  const r = teamTrips({})!;
  assert.deepEqual([r.rows.length, r.available, r.total.count, r.total.wins], [14,42,39,30]);
  assert.deepEqual([r.opening.wins, r.closing.wins, r.consecutive.count, r.longest], [12,9,7,6]);
  assert.deepEqual(r.rows.map(g => g.side), Array(14).fill("Away"));
  assert.equal(r.rows[0].rivals, 1);
  const singles = teamTrips({ min: "1" })!;
  assert.deepEqual(singles.opening, r.opening);
  assert.deepEqual(singles.closing, r.closing);
  assert.equal(singles.total.count, 46);
});

test("inclusive cutoff never looks ahead to complete a run", () => {
  const r = teamTrips({ through: "2025-05-10", min: "1" })!;
  assert.ok(r.rows[0].latest);
  assert.equal(r.rows[0].count, 1);
  assert.equal(r.rows[0].end.date, "2025-05-10");
  assert.equal(teamTrips({ through: "2025-05-12" })!.rows[0].count, 2);
  assert.equal(teamTrips({ through: "2024-10-22" })!.total.rate, null);
  assert.equal(tripsCsv(new URLSearchParams("through=2024-10-22")), null);
});

test("a rest threshold starts new runs without losing games and sorting respects length and margin", () => {
  const r = teamTrips({ side: "Home", min: "3", pause: "3", order: "Longest" })!;
  assert.deepEqual([r.rows.length,r.total.count,r.available,r.rows[0].span,r.rows[0].rivals], [4,18,45,13,7]);
  const all = teamTrips(r.query({ side: "All", min: "1" }))!;
  assert.equal(all.total.count, 93);
  const best = teamTrips(r.query({ order: "Best margin" }))!;
  const worst = teamTrips(r.query({ order: "Worst margin" }))!;
  assert.equal(best.rows[0].margin, worst.rows.at(-1)?.margin);
  assert.equal(worst.rows[0].margin, best.rows.at(-1)?.margin);
});

test("each archived game appears exactly once per club and rest thresholds are inclusive", () => {
  for (const season of years) {
    const data = leagueSample(season, "All", "")!;
    for (const team of sqlTeams) {
      const games = data.games.filter(g => g.code === team.code);
      const r = teamTrips({ team: team.code, season, pause: "3", min: "1", side: "All" })!;
      const runs = [...r.rows].reverse();
      assert.deepEqual(runs.flatMap(run => run.games), games);
      assert.equal(r.total.count, games.length);
      for (const [i, game] of games.entries()) {
        const starts = !i || games[i-1].side !== game.side ||
          Date.parse(game.date) - Date.parse(games[i-1].date) >= 4 * 86400000;
        assert.equal(runs.some(run => run.first.ref === game.ref), starts);
      }
    }
  }
});

test("both exports include enough context to replay; invalid selections cannot export unrelated data", () => {
  const r = teamTrips({})!;
  assert.equal(tripsCsv(r.query())!.split("\r\n").length, 15);
  const games = tripsCsv(r.query({ detail: "games" }))!.split("\r\n");
  assert.equal(games.length, 40);
  assert.ok(games[1].includes(r.source.sha256));
  assert.ok(games[1].includes("record=" + r.rows[0].first.ref));
  assert.ok(games[1].includes("through=" + r.through));
  for (const bad of ["season=2020", "side=away", "min=0", "min=2&min=2", "team=xyz", "pause=0",
    "order=Random", "through=2025-02-29", "through=2024-03-01", "detail=trips", "detail=games&detail=games"]) {
    assert.equal(tripsCsv(new URLSearchParams(bad)), null);
  }
  assert.equal(teamTrips({ side: ["Home","Away"] }), null);
});
