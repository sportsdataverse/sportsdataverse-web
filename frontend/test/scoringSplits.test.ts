import test from "node:test";
import assert from "node:assert/strict";
import { scoringSplits, splitsCsv, splitFilters } from "../lib/scoringSplits.ts";
import { clubGames } from "../lib/restReport.ts";

test("season games reconcile with periods, calendar months and schedule designations", () => {
  let total = 0;
  for (const season of splitFilters.season) for (const team of splitFilters.team) {
    const r = scoringSplits({ season, team })!;
    const source = clubGames.filter(g => String(g.season) === season && g.teams.includes(team));
    assert.deepEqual(r.included.map(g => g.ref), source.map(g => g.ref));
    total += source.length;
    const net = source.reduce((sum,g) => sum + (g.scores[0] - g.scores[1]) * (team === g.teams[0] ? 1 : -1), 0);
    for (const groups of [[r.before, r.after], r.months, r.venues]) {
      assert.equal(groups.reduce((n,g) => n + g.net, 0), net);
      assert.equal(groups.reduce((n,g) => n + g.games, 0), source.length);
      for (const g of groups) {
        assert.equal(g.wins + g.losses + g.ties, g.games);
        assert.equal(g.mean, g.games ? g.net / g.games : null);
        assert.ok(!g.games || Math.abs(g.points! - g.allowed! - g.mean!) < 1e-9);
      }
    }
  }
  assert.equal(total, 7924);
});

test("the split date belongs to the second sample and nearest windows use filtered games", () => {
  const r = scoringSplits({ pivot: "2025-03-14", window: "Nearest 5", side: "Away" })!;
  assert.deepEqual([r.availableBefore, r.availableAfter, r.before.games, r.after.games], [31,15,5,5]);
  assert.equal(r.before.last, "2025-02-26");
  assert.equal(r.after.first, r.pivot);
  assert.deepEqual([r.before.mean, r.after.mean, r.before.wins, r.after.wins], [11,13.4,4,5]);
  assert.ok(r.included.every(g => g.side === "Away"));
  assert.equal(r.venues.find(v => v.label === "Home")?.mean, null);
  const full = scoringSplits({})!;
  for (const g of r.included) assert.equal(g.daysOff, full.included.find(t => t.ref === g.ref)?.daysOff);
  assert.equal(scoringSplits(r.query({ window: "Equal counts" }))!.included.length, 30);
});

test("shorter histories limit both windows and a missing side never becomes a zero margin", () => {
  const r = scoringSplits({ team: "Detroit Pistons", season: "2024", pivot: "2023-10-30", window: "Nearest 5" })!;
  assert.deepEqual([r.before.games, r.after.games, r.availableAfter], [3,3,79]);
  const opener = scoringSplits({ pivot: "2024-10-22" })!;
  assert.equal(opener.before.mean, null);
  assert.equal(opener.before.rate, null);
  assert.equal(opener.before.points, null);
  assert.equal(opener.after.games, 93);
  assert.equal(scoringSplits(opener.query({ window: "Nearest 10" }))!.included.length, 0);
  assert.equal(splitsCsv(opener.query({ window: "Equal counts" })), null);
});

test("exports preserve filters and carry one row per selected game or group", () => {
  const r = scoringSplits({})!;
  assert.deepEqual([r.before.games, r.after.games, r.months.length], [33,60,8]);
  const data = splitsCsv(r.query())!;
  assert.equal(data.trim().split(/\r?\n/).length, 13);
  assert.ok(data.includes(r.source.sha256));
  const raw = splitsCsv(r.query({ detail: "games" }))!;
  assert.equal(raw.trim().split(/\r?\n/).length, 94);
  assert.ok(raw.includes(r.included[0].ref));
  const narrow = scoringSplits({ rest: "Back-to-back", opponent: "Brooklyn Nets" })!;
  assert.equal(narrow.included.length, 2);
  assert.ok(narrow.included.every(g => g.daysOff === 0 && g.opponent === "Brooklyn Nets"));
});

test("paired samples are limited to the selected games and include traceable links",()=>{
  const r=scoringSplits({basis:"Designation",pivot:"2025-03-14",side:"Away",window:"Nearest 5"})!;
  assert.equal(r.matched.pairs.length,5);
  assert.equal(r.matched.pairs[0].prior,r.left.at(-1));
  const file=splitsCsv(r.query({detail:"pairs"}))!;
  assert.equal(file.split("\r\n").length,6);
  assert.ok(file.includes(r.source.sha256) && file.includes("basis=Designation") && file.includes(r.right[0].ref));
  for (const q of ["pivot=2024-10-22","basis=Other","basis=Opponent&basis=Opponent"])
    assert.equal(splitsCsv(new URLSearchParams(q+"&detail=pairs")),null);
});

test("impossible, repeated and unlisted choices fail consistently", () => {
  for (const raw of ["pivot=2025-02-29", "pivot=2024-10-21", "pivot=2024-11-01&pivot=", "team=Boston+Celtics&team=Boston+Celtics",
    "opponent=Boston+Celtics", "side=All&side=Away", "season=2028", "window=100", "rest=never"]) {
    const p = new URLSearchParams(raw);
    assert.equal(scoringSplits(p), null);
    assert.equal(splitsCsv(p), null);
  }
  assert.equal(splitsCsv(new URLSearchParams("detail=games&detail=games")), null);
});
