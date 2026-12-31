import assert from "node:assert/strict";
import test from "node:test";
import { teamRematches, rematchesCsv } from "../lib/teamRematches.ts";
import { leagueSample, years } from "../lib/standings.ts";
import { sqlTeams } from "../lib/sqlTeams.ts";

test("every game after the first meeting pairs exactly once with the most recent prior meeting", () => {
  for (const season of years) {
    const { games } = leagueSample(season, "All", "")!;
    for (const team of sqlTeams) {
      const schedule = games.filter(g => g.code === team.code);
      const { rows } = teamRematches({ season, team: team.code })!;
      assert.equal(rows.length, schedule.length - new Set(schedule.map(g => g.opponent)).size);
      assert.equal(new Set(rows.map(r => r.game.ref)).size, rows.length);
      for (const r of rows) {
        const i = schedule.findIndex(g => g.ref === r.game.ref);
        const j = schedule.slice(0,i).findLastIndex(g => g.opponent === r.opponent);
        assert.equal(r.before.ref, schedule[j].ref);
        assert.equal(i - j - 1, r.intervening);
        assert.equal(r.swing, r.game.scored - r.before.scored - (r.game.allowed - r.before.allowed));
      }
    }
  }
});

test("matched baselines and gains use actual pair counts and outcomes", () => {
  const r = teamRematches({})!;
  assert.deepEqual([r.total.prior.wins, r.total.returns.wins, r.total.recoveries, r.total.gains, r.total.swing],
    [47,46,14,31,-0.4375]);
  assert.equal(r.byOpponent.reduce((n,o) => n + o.returns.count, 0), r.rows.length);
  assert.equal(r.byOpponent.reduce((n,o) => n + o.recoveries, 0), r.total.recoveries);
  const switched = teamRematches({ prior: "Loss", switch: "Changed", order: "Biggest gain" })!;
  assert.equal(switched.rows.length, 12);
  assert.equal(switched.total.recoveries, 11);
  assert.ok(switched.rows.every(r => r.before.side !== r.game.side && r.prior === "Loss"));
  assert.deepEqual(switched.rows.slice(0,2).map(r => r.swing), [46,40]);
  const gs = teamRematches(switched.query({ opponent: "GS" }))!;
  assert.deepEqual(gs.rows.map(r => [r.days,r.intervening]), [[75,33]]);
});

test("immediate series games can be used by two adjacent pairs", () => {
  const r = teamRematches({ opponent: "NY", sequence: "Immediate" })!;
  assert.equal(r.rows.length, 5);
  assert.equal(r.rows[0].before.ref, r.rows[1].game.ref);
  assert.ok(r.rows.every(g => g.intervening === 0));
  const others = teamRematches({ opponent: "NY", sequence: "Other games between" })!;
  assert.equal(others.rows.length, 4);
  assert.ok(others.rows.every(g => g.intervening > 0));
  const within = teamRematches({ days: "7", order: "Shortest wait" })!;
  assert.equal(within.rows.length, 15);
  assert.equal(within.rows[0].days, 1);
  assert.ok(within.rows.every(r => r.days <= 7));
});

test("cutoff and designation apply to the return game without changing its predecessor", () => {
  const r = teamRematches({ team: "MIA", through: "2025-03-14", side: "Home" })!;
  assert.equal(r.rows.length, 17);
  assert.ok(r.rows.every(g => g.game.side === "Home" && g.game.date <= r.through));
  assert.equal(r.rows[0].game.date, "2025-03-14");
  assert.equal(r.rows[0].before.date, "2025-02-10");
  const empty = teamRematches({ through: "2024-10-22" })!;
  assert.equal(empty.total.swing, null);
  assert.equal(rematchesCsv(empty.query()), null);
});

test("reject invalid teams, repeated options, malformed dates and unsupported evidence formats", () => {
  for (const query of ["opponent=BOS", "opponent=NY&opponent=All", "season=2024&season=2024",
    "team=ny", "prior=Fluke", "days=0", "switch=Other", "through=2025-02-29",
    "order=Newest&order=Newest", "sequence=No", "detail=games", "detail=opponents&detail=opponents"]) {
    assert.equal(rematchesCsv(new URLSearchParams(query)), null);
  }
  assert.equal(teamRematches({ prior: ["Win","Loss"] }), null);
});

test("paired and opponent exports retain filters, source details and both record links", () => {
  const r = teamRematches({ opponent: "NY" })!;
  const pairs = rematchesCsv(r.query())!.split("\r\n");
  assert.equal(pairs.length, 10);
  assert.ok(pairs[1].includes("record=" + r.rows[0].game.ref));
  assert.ok(pairs[1].includes("record=" + r.rows[0].before.ref));
  const byOpponent = rematchesCsv(r.query({ detail: "opponents" }))!.split("\r\n");
  assert.equal(byOpponent.length, 2);
  assert.ok(byOpponent[1].includes("opponent=NY"));
  assert.ok(byOpponent[1].includes(r.source.sha256));
});
