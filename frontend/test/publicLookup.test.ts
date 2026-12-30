import { test } from "node:test";
import assert from "node:assert/strict";
import {
  gameFilterIssue, gameResult, gameSummary, hasScore, leagues, lookup, lookupFilters, opponents, records, scoringRates, teamReport,
} from "../lib/publicLookup.ts";
import { gameExport, summaryExport } from "../lib/publicLookupCsv.ts";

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

test("designation and outcome follow the exact team even when the same game is reversed", () => {
  const params = new URLSearchParams({ ...matchup, side: "Home", result: "Loss", close: "1" });
  const narrow = lookup(params);
  assert.deepEqual(narrow.map(g => g.date), ["2025-06-05"]);
  assert.deepEqual(lookup(new URLSearchParams({
    ...matchup, team: pacers, opponent: thunder, side: "Away", result: "Win", close: "1",
  })), narrow);
  assert.equal(gameResult([0, 0], 1), "Tie");
  assert.equal(lookup(new URLSearchParams({ ...matchup, result: "Tie" })).length, 0);
  const close = lookup(new URLSearchParams("close=1"));
  const margin = (g: typeof close[number]) => Math.abs(g.scores![0] - g.scores![1]);
  assert.ok(close.every(r => r.kind === "Game" && margin(r) <= 3));
  assert.ok(close.some(r => margin(r) === 3));
});

test("invalid designations, partial team scopes and incompatible filters fail closed", () => {
  for (const query of ["side=Home", "team=Thunder&exact=1&result=Win", "team=Indiana+Pacers&side=Away",
    "close=0", "close=1&kind=Team", "close=1&league=MBB", "side=Unknown", "result=Wrong"]) {
    const params = new URLSearchParams(query);
    assert.ok(gameFilterIssue(params));
    assert.deepEqual(lookup(params), []);
    assert.equal(gameExport(params), null);
  }
});

test("per-game rates use only scored games and keep unrounded margins", () => {
  const params = new URLSearchParams(matchup);
  const games = lookup(params);
  const missing = { ...games[0], scores: undefined };
  assert.equal(hasScore(new Array(2)), false);
  assert.equal(scoringRates(gameSummary([missing], params)), null);
  assert.deepEqual(scoringRates(gameSummary([...games, missing], params)),
    { net: 46, points: 1017 / 9, against: 971 / 9, margin: 46 / 9 });
});

test("filtered exports span pages, match order and cite the public source only", () => {
  const params = new URLSearchParams("token=SECRET&page=2&record=invalid&season=2025&season=2024&sort=oldest&side=Home");
  params.set("team", thunder);
  params.set("exact", "1");
  const query = lookupFilters(params);
  assert.deepEqual(query, lookupFilters({ team: thunder, exact: "1", season: ["2025", "2024"], sort: "oldest", side: "Home" }));
  assert.equal(query.toString(), "team=Oklahoma+City+Thunder&season=2025&exact=1&side=Home&sort=oldest");
  const games = lookup(query);
  const text = gameExport(params)!;
  assert.doesNotMatch(text, /SECRET|invalid|page=|undefined/);
  const rows = text.split("\r\n").slice(1);
  assert.ok(rows.length > 20);
  assert.equal(rows.length, games.length);
  for (const [i, row] of rows.entries()) {
    assert.ok(row.includes("record=" + games[i].ref + "#record"));
    assert.match(row, /schedule_2025\.csv","ESPN via SportsDataverse","https:\/\/creativecommons.org/);
  }
  assert.equal(gameExport(new URLSearchParams("kind=Player")), null);
});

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

test("form and streak follow filtered dates, independent of displayed order and page", () => {
  for (const sort of ["newest", "oldest", ""]) {
    const params = new URLSearchParams({ ...matchup, sort, page: "2" });
    const games = lookup(params);
    const original = games.slice();
    const report = teamReport(games, params)!;
    assert.deepEqual(games, original);
    assert.deepEqual(report.form, ["Loss", "Win", "Win", "Loss", "Win"]);
    assert.equal(report.streak, 1);
    assert.equal(report.result, "Win");
    assert.deepEqual(report.windows.map(({ label, totals: t, margin }) => [label, t.wins, t.losses, margin]), [
      ["All", 6, 3, 46 / 9], ["Last 5", 3, 2, 4 / 5], ["Home", 4, 1, 59 / 5], ["Away", 2, 2, -13 / 4],
    ]);
    assert.equal(report.biggestWin?.game.date, "2025-03-29");
    assert.equal(report.biggestWin?.margin, 21);
    assert.equal(report.biggestLoss?.game.date, "2025-06-19");
    assert.equal(report.biggestLoss?.margin, -17);
  }
});

test("form skips missing scores, counts streaks beyond five and keeps the most recent tied extreme", () => {
  const params = new URLSearchParams({ ...matchup, team: pacers, opponent: thunder });
  const base = lookup(params)[0];
  const games = Array.from({ length: 7 }, (_, i) => ({
    ...base, teams: [thunder, pacers], scores: [100, 101], date: "2025-01-0" + (i + 1),
  }));
  const report = teamReport([...games, { ...base, date: "2025-01-08", scores: undefined }], params)!;
  assert.equal(report.form.length, 5);
  assert.equal(report.summary.unavailable, 1);
  assert.equal(report.streak, 7);
  assert.equal(report.biggestWin?.game.date, "2025-01-07");
  assert.equal(report.biggestLoss, undefined);
  assert.deepEqual(report.windows.map(w => w.label), ["All", "Last 5", "Home"]);
  const tied = teamReport([{ ...base, scores: [0, 0] }, { ...base, scores: [2, 2] }], params)!;
  assert.equal(tied.streak, 2);
  assert.equal(tied.result, "Tie");
  assert.equal(tied.biggestWin, undefined);
  assert.equal(tied.biggestLoss, undefined);
});

test("team CSV cites only matching releases and omits raw input, partial teams, invalid filters and pages", () => {
  const params = new URLSearchParams({ ...matchup, sort: "newest", record: "invalid", token: "secret", q: "CITY", page: "2" });
  const data = summaryExport(params)!;
  assert.doesNotMatch(data, /CITY|secret|invalid|page=|undefined|2024\.csv|2026\.csv/);
  const [, all, recent, home, away] = data.split("\r\n");
  assert.match(all, /"All","2024-12-26","2025-06-22","9","6","3","0","1017","971"/);
  assert.match(recent, /"Last 5","2025-06-11","2025-06-22","5","3","2","0","532","528","0.8"/);
  for (const row of [all, recent, home, away]) assert.match(row, /schedule_2025\.csv","ESPN via SportsDataverse","https:\/\/creativecommons.org/);
  params.set("result", "Loss");
  params.set("side", "Home");
  params.set("close", "1");
  assert.equal(summaryExport(params)!.split("\r\n").length, 4);
  assert.match(summaryExport(params)!, /"Last 1","2025-06-05","2025-06-05","1","0","1"/);
  assert.ok(summaryExport(params)!.includes('"Indiana Pacers","Home","Loss","true","true"'));
  params.set("side", "invalid");
  assert.equal(summaryExport(params), null);
  params.delete("side");
  params.set("opponent", "=1+1");
  assert.equal(summaryExport(params), null);
  assert.equal(summaryExport(new URLSearchParams({ team: "Thunder" })), null);
  assert.equal(summaryExport(new URLSearchParams({ team: thunder, kind: "Player", exact: "1" })), null);
});
