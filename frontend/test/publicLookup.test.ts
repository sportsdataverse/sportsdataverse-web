import { test } from "node:test";
import assert from "node:assert/strict";
import { gameSummary, leagues, lookup, opponents, records } from "../lib/publicLookup.ts";

test("duplicate player names stay separate by team and season", () => {
  const matches = lookup(new URLSearchParams("q=AJ+Smith&league=MBB&season=2025&kind=Player"));
  assert.deepEqual(matches.map(r => r.teams[0]), ["Charleston Cougars", "James Madison Dukes"]);
  assert.equal(lookup(new URLSearchParams("q=aj+smith&team=Charleston")).length, 1);
  assert.ok(leagues.includes("NBA") && leagues.includes("MBB"));
  assert.equal(new Set(records.map(r => r.ref)).size, records.length);
  assert.doesNotMatch(JSON.stringify(records), /athlete_id|team_id|game_id|provider_id/);
});

test("only played games appear, date filters exclude rosters and same-date games remain distinct", () => {
  assert.equal(lookup(new URLSearchParams("kind=Game&season=2025")).length, 1324);
  const final = lookup(new URLSearchParams("team=Thunder&date=2025-06-22"));
  assert.equal(final.length, 1);
  assert.deepEqual(final[0].scores, [91, 103]);
  assert.equal(lookup(new URLSearchParams("date=2026-02-15&team=Stripes&q=Team+Stars")).length, 2);
  const rescheduled = lookup(new URLSearchParams("q=Bucks+at+New+Orleans&season=2025"));
  assert.deepEqual(rescheduled.map(r => r.date), ["2025-04-06"]);
  assert.deepEqual(lookup(new URLSearchParams("league=private")), []);
});

const thunder = "Oklahoma City Thunder", pacers = "Indiana Pacers";
const matchup = { team: thunder, opponent: pacers, season: "2025", exact: "1" };

test("exact scope respects existing case and accent folding without changing record links", () => {
  const player = new URLSearchParams({ q: "  ÁJ Smíth ", team: "charleston cougars", exact: "1", kind: "Player" });
  assert.deepEqual(lookup(player).map(r => r.ref), ["d4eb2519d4e41d9d"]);
  player.set("team", "Charleston");
  assert.equal(lookup(player).length, 0);
  player.delete("exact");
  assert.equal(lookup(player).length, 1);
});

test("a matchup includes either venue and assigns each filter to a different side", () => {
  assert.ok(opponents.includes(pacers));
  const params = new URLSearchParams(matchup);
  const games = lookup(params);
  assert.ok(games.every(r => r.kind === "Game"));
  assert.deepEqual(new Set(games.map(g => g.teams[0])), new Set([thunder, pacers]));
  assert.deepEqual(gameSummary(games, params),
    { name: thunder, games: 9, wins: 6, losses: 3, scored: 1017, allowed: 971, ties: 0, unavailable: 0 });
  const inverse = new URLSearchParams({ ...matchup, team: pacers, opponent: thunder });
  assert.deepEqual(lookup(inverse), games);
  assert.deepEqual(gameSummary(games, inverse),
    { name: pacers, games: 9, wins: 3, losses: 6, scored: 971, allowed: 1017, ties: 0, unavailable: 0 });
  params.delete("exact");
  assert.equal(gameSummary(games, params), null);
  params.set("team", "Pacers");
  assert.equal(lookup(params).length, 0);
  params.delete("team");
  assert.ok(lookup(params).length > 20);
  params.set("kind", "Team");
  assert.equal(lookup(params).length, 0);
});

test("ties, unavailable scores and an actual zero have distinct outcomes", () => {
  const params = new URLSearchParams(matchup);
  const game = { ...lookup(params)[0], teams: [thunder, pacers] };
  assert.deepEqual(gameSummary([
    { ...game, scores: [0, 2] }, { ...game, scores: [0, 0] }, { ...game, scores: undefined },
    { ...game, scores: [1, NaN] }, { ...game, scores: [1] }, { ...game, scores: [-1, 0] },
  ], params), { name: thunder, games: 2, wins: 0, losses: 1, ties: 1, scored: 0, allowed: 2, unavailable: 4 });
  assert.equal(gameSummary([], params), null);
});

test("date order keeps same-day ties stable and undated records last without mutating the index", () => {
  const params = new URLSearchParams({ team: thunder, exact: "1", season: "2025" });
  const archive = lookup(params);
  for (const sort of ["oldest", "newest"]) {
    params.set("sort", sort);
    const rows = lookup(params);
    assert.equal(rows.at(-1)?.kind, archive.filter(r => !r.date).at(-1)?.kind);
    const dated = rows.filter(r => r.date);
    assert.deepEqual(rows.slice(0, dated.length), dated);
    assert.ok(dated.every((r, i) => !i || (sort === "oldest" ? r.date! >= dated[i-1].date! : r.date! <= dated[i-1].date!)));
    const sameDay = new URLSearchParams({ date: "2026-02-15", team: "Stripes", q: "Team Stars" });
    const original = lookup(sameDay);
    sameDay.set("sort", sort);
    assert.deepEqual(lookup(sameDay), original);
  }
  params.delete("sort");
  assert.deepEqual(lookup(params), archive);
});
