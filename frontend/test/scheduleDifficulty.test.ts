import test from "node:test";
import assert from "node:assert/strict";
import { difficultyCsv, difficultyFilters, scheduleDifficulty } from "../lib/scheduleDifficulty.ts";
import { clubGames } from "../lib/restReport.ts";
import { sqlTeams } from "../lib/sqlTeams.ts";

const names = new Map(sqlTeams.map(t => [t.code, t.name]));

test("all 90 schedules reconstruct from raw scores excluding every direct meeting", () => {
  let total = 0, pairs = 0;
  for (const season of difficultyFilters.season) {
    const games = clubGames.filter(g => String(g.season) === season);
    const result = scheduleDifficulty({ season })!;
    assert.equal(result.ranked.length, 30);
    for (const team of result.rows) {
      const selected = games.filter(g => g.teams.includes(team.name));
      assert.equal(team.games.length, selected.length);
      total += selected.length;
      let sum = 0;
      for (const opp of team.opponents) {
        pairs++;
        const name = names.get(opp.code)!;
        const others = games.filter(g => g.teams.includes(name) && !g.teams.includes(team.name));
        const wins = others.reduce((n,g) => {
          const i = g.teams.indexOf(name), margin = g.scores[i] - g.scores[1-i];
          return n + (margin > 0 ? 1 : margin === 0 ? 0.5 : 0);
        }, 0);
        assert.equal(opp.rest.count, others.length);
        assert.equal(opp.rate, wins / others.length);
        sum += selected.filter(g => g.teams.includes(name)).length * wins / others.length;
      }
      assert.ok(Math.abs(team.average! - sum / selected.length) < 1e-12);
    }
  }
  assert.equal(total, 7924);
  assert.equal(pairs, 2610);
});

const away = { team: "MIA", through: "2025-03-14", sample: "Away", recent: "20", min: "5", outside: "5" };

test("the cutoff applies to both records, but designation and game caps apply only to the measured schedule", () => {
  const r = scheduleDifficulty(away)!;
  assert.equal(r.focus.score, 49.47);
  assert.equal(r.focus.rank, 17);
  assert.equal(r.focus.games.length, 20);
  assert.ok(r.focus.games.every(g => g.side === "Away" && g.date <= away.through));
  const cavs = r.focus.opponents[0];
  const outside = clubGames.filter(g => g.season === 2025 && g.date <= away.through &&
    g.teams.includes("Cleveland Cavaliers") && !g.teams.includes("Miami Heat"));
  assert.equal(cavs.code, "CLE");
  assert.equal(cavs.rest.count, outside.length);
  assert.equal(cavs.rest.count, 63);
  assert.equal(cavs.weight, 1);
  assert.equal(r.focus.totalWeight, 20);
});

test("distinct weighting counts a repeat opponent only once and ranks rounded averages", () => {
  const r = scheduleDifficulty({ ...away, weight: "Per opponent" })!;
  const f = r.focus;
  assert.equal(f.score, 50.22);
  assert.equal(f.rank, 13);
  assert.equal(f.totalWeight, 17);
  assert.ok(f.rated.every(o => o.weight === 1));
  assert.ok(f.rated.some(o => o.meetings.length > 1));
  assert.equal(f.average, f.rated.reduce((sum,o) => sum + o.rate!, 0) / f.rated.length);
  assert.equal(r.rows[0].code, "BOS");
  assert.ok(Math.abs(r.median! - (r.rows[14].score! + r.rows[15].score!) / 2) < 1e-8);
});

test("unobserved opponents have zero weight and missing difficulty, distinct from a scored but unranked team", () => {
  const first = scheduleDifficulty({ through: "2024-10-22" })!;
  assert.equal(first.ranked.length, 0);
  assert.equal(first.focus.games.length, 1);
  assert.equal(first.focus.opponents[0].weight, 0);
  assert.equal(first.focus.score, null);
  assert.equal(first.median, null);
  const partial = scheduleDifficulty({ through: "2024-10-25" })!;
  assert.equal(partial.focus.rank, 1);
  assert.equal(partial.focus.count, 1);
  assert.equal(partial.focus.games.length, 2);
  assert.ok(partial.ranked.filter(t => t.rank === 1).length > 1);
  const small = scheduleDifficulty(partial.query({ min: "5" }))!;
  assert.equal(small.focus.rank, null);
  assert.equal(small.focus.score, 100);
  assert.equal(scheduleDifficulty(partial.query({ outside: "5" }))!.focus.score, null);
});

test("CSV rankings and game evidence preserve sample choices, citation and source links", () => {
  const r = scheduleDifficulty({ ...away, weight: "Per opponent" })!;
  const rankings = difficultyCsv(r.query())!;
  assert.equal(rankings.trim().split("\n").length, 31);
  assert.ok(rankings.includes(r.source.sha256));
  assert.match(rankings, /"50.22"/);
  const games = difficultyCsv(r.query({ detail: "games" }))!;
  assert.equal(games.trim().split("\n").length, 21);
  for (const game of r.focus.games) assert.ok(games.includes("record=" + game.ref));
  assert.match(games, /"0.5"/);
  assert.equal(difficultyCsv(r.query({ detail: "raw" })), null);
  assert.equal(difficultyCsv(new URLSearchParams("detail=games&detail=games")), null);
});

test("invalid filters, impossible dates and repeated inputs do not publish rankings", () => {
  for (const selection of ["sample=All&sample=Away", "season=2099", "through=2025-02-29", "team=ATL&team=ATL",
    "through=2024-06-10", "through=2025-12-01", "through=&through=", "team=BO", "outside=0", "weight=Per",
    "recent=-1", "min=00"]) {
    assert.equal(scheduleDifficulty(new URLSearchParams(selection)), null);
  }
  assert.equal(scheduleDifficulty({ team: ["MIA","DAL"] }), null);
});
