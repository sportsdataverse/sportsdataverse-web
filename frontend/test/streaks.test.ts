import assert from "node:assert/strict";
import test from "node:test";
import { clubGames, clubs } from "../lib/restReport.ts";
import { runs, streakCsv, streakFilters, streakReport } from "../lib/streaks.ts";

test("opponents select entire streaks, including intervening matchups and excluding the breaker", () => {
  const r = streakReport({ season: "2024", team: "Detroit Pistons", min: "20", outcome: "Losses" })!;
  const s = r.selected;
  assert.equal(r.rows.length, 1);
  assert.deepEqual([s.first, s.last, s.length, s.days], ["2023-10-30", "2023-12-28", 28, 60]);
  assert.deepEqual([s.home, s.close, s.net], [14, 2, -379]);
  assert.equal(s.breaker?.opponent, "Toronto Raptors");
  assert.equal(s.breaker?.margin, 2);
  assert.equal(streakReport(r.query({ opponent: "Boston Celtics" }))!.selected.length, 28);
  const absent = clubs.find(c => c !== s.team && s.games.every(g => g.opponent !== c))!;
  assert.equal(streakReport(r.query({ opponent: absent }))!.rows.length, 0);
});

test("ties end a run once and do not start or connect streaks", () => {
  const games = [1, 3, 0, 0, 1, -2, -5].map((margin, i) => ({
    margin, points: 90 + margin, allowed: 90, date: String(i), ref: String(i), side: "Away", opponent: "B",
  }));
  const spans = runs(games);
  assert.deepEqual(spans.map(r => [r.outcome, r.games.length, r.breaker?.ref]), [
    ["Wins", 2, "2"], ["Wins", 1, "5"], ["Losses", 2, undefined],
  ]);
});

test("every archived club sequence partitions into maximal runs with original scores and record links", () => {
  let total = 0;
  for (const season of streakFilters.season) {
    const report = streakReport({ season, min: "1", outcome: "Both" })!;
    const complete = report.rows;
    assert.equal(new Set(complete.map(r => r.id)).size, complete.length);
    assert.equal(streakReport(report.query({ status: "Through last game" }))!.rows.length, 30);
    for (const team of clubs) {
      const source = clubGames.filter(g => String(g.season) === season && g.teams.includes(team));
      const ordered = complete.filter(r => r.team === team).sort((a,b) => a.first.localeCompare(b.first));
      const games = ordered.flatMap(r => r.games);
      total += games.length;
      assert.deepEqual(games.map(g => g.ref), source.map(g => g.ref));
      games.forEach((g,i) => assert.equal(g.points, source[i].scores[source[i].teams.indexOf(team)]));
      ordered.forEach((r,i) => {
        assert.ok(r.games.every(g => r.outcome === "Wins" ? g.margin > 0 : g.margin < 0));
        assert.equal(r.breaker, ordered[i+1]?.games[0]);
        assert.notEqual(r.outcome, ordered[i+1]?.outcome);
      });
    }
  }
  assert.equal(total, 7924);
});

test("ordering and selection preserve full summary exports across pages", () => {
  const r = streakReport({})!;
  assert.equal(r.rows.length, 165);
  assert.equal(r.selected.team, "Cleveland Cavaliers");
  assert.equal(r.selected.length, 16);
  for (const sort of streakFilters.sort) {
    const { rows } = streakReport({ sort })!;
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i-1], b = rows[i];
      if (sort === "Longest") assert.ok(a.length >= b.length);
      if (sort === "Most recent") assert.ok(a.last >= b.last);
      if (sort === "Closest average") assert.ok(Math.abs(a.mean) <= Math.abs(b.mean));
    }
  }
  const next = streakReport(r.query({ page: "2" }))!;
  const pick = next.visible[2].id;
  const focused = streakReport(r.query({ pick }))!;
  assert.equal(focused.page, 2);
  assert.equal(streakReport(r.query({ pick, page: "1" })), null);
  assert.equal(focused.selected.id, pick);
  assert.equal(streakCsv(r.query()), streakCsv(r.query({ page: "2" })));
  const csv = streakCsv(r.query({ pick, detail: "games" }))!;
  assert.equal(csv.trim().split(/\r?\n/).length, focused.selected.length + 1);
  assert.ok(csv.includes(focused.selected.games[0].ref) && csv.includes(r.source.sha256));
});

test("milestones cover every page and export exact filter links", () => {
  const r=streakReport({outcome:"Losses",season:"2024",min:"10"})!;
  assert.equal(r.milestones[0].reached,r.rows.length);
  assert.equal(r.milestones.at(-1)!.length,28);
  const text=streakCsv(r.query({detail:"milestones"}))!;
  assert.ok(text.includes(r.source.sha256) && text.includes("outcome=Losses"));
  assert.equal(text.split("\r\n").length,20);
  assert.equal(streakCsv(new URLSearchParams("detail=milestones&detail=games")),null);
});

test("invalid, repeated and empty selections cannot download a different report", () => {
  for (const raw of ["season=2027", "team=Boston+Celtics&opponent=Boston+Celtics", "min=0", "pick=missing",
    "sort=Longest&sort=Longest", "outcome=any", "page=0", "page=18", "status=Both", "min=20"]) {
    assert.equal(streakCsv(new URLSearchParams(raw)), null);
  }
  assert.equal(streakCsv(new URLSearchParams({ detail: "games" })), null);
});
