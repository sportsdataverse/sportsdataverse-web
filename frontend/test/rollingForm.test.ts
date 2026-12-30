import assert from "node:assert/strict";
import test from "node:test";
import { formCsv, formFilters, rollingForm } from "../lib/rollingForm.ts";
import { clubGames } from "../lib/restReport.ts";

test("each ten-game window matches the archived scores from the team's perspective", () => {
  let windows = 0;
  for (const season of formFilters.season) for (const team of formFilters.team) {
    const source = clubGames.filter(g => g.season === Number(season) && g.teams.includes(team));
    const report = rollingForm({ season, team })!;
    assert.equal(report.windows.length, source.length - 9);
    report.windows.forEach((w,i) => {
      let points = 0, allowed = 0, wins = 0;
      for (const g of source.slice(i, i + 10)) {
        const a = g.scores[g.teams.indexOf(team)], b = g.scores[1 - g.teams.indexOf(team)];
        points += a;
        allowed += b;
        wins += a === b ? 0.5 : Number(a > b);
      }
      assert.equal(w.end, source[i + 9].ref);
      assert.deepEqual([w.Scored, w.Allowed, w.Margin, w["Win %"]],
        [points / 10, allowed / 10, (points - allowed) / 10, wins * 10]);
      windows++;
    });
  }
  assert.equal(windows, 7114);
});

const away = { side: "Away", length: "5", through: "2025-03-14", metric: "Scored" };

test("game filters and inclusive dates precede windows, with separate overlapping and disjoint references", () => {
  const r = rollingForm(away)!;
  assert.equal(r.windows.length, 28);
  assert.equal(r.current.last, away.through);
  assert.equal(r.current.Scored, 107.6);
  assert.equal(r.previous.end, r.sample.at(-2)?.ref);
  assert.equal(r.prior.end, r.dropped?.ref);
  assert.equal(r.prior.Scored, 120.2);
  assert.equal(r.high?.Scored, 124.2);
  assert.equal(r.low?.Scored, 106.8);
  assert.equal(r.recent.length, 12);
  const early = rollingForm(r.query(r.windows[0].end))!;
  assert.equal(early.baseline?.games, 5);
  assert.equal(early.recent.length, 1);
  assert.equal(early.previous, undefined);
  assert.equal(early.prior, undefined);
  assert.equal(early.dropped, null);
});

test("days off remain anchored to the full schedule and ties select the latest extreme", () => {
  const all = rollingForm({})!;
  const r = rollingForm({ side: "Away", rest: "One day", metric: "Win %", length: "3" })!;
  assert.deepEqual(r.games, all.games.filter(g => g.side === "Away" && g.daysOff === 1));
  const best = Math.max(...r.windows.map(w => w["Win %"]));
  assert.equal(r.high, r.windows.filter(w => w["Win %"] === best).at(-1));
});

test("invalid and repeated selections fail closed, while short samples stay distinguishable", () => {
  for (const bad of ["length=0", "length=3&length=3", "through=2025-02-29", "through=2024-02-29", "end=0",
    "side=home", "season=2023", "team=x", "metric=mean", "end=&end="]) {
    assert.equal(rollingForm(new URLSearchParams(bad)), null);
  }
  assert.equal(rollingForm({ metric: ["Win %", "Margin"] }), null);
  const early = rollingForm({ through: "2024-10-22" })!;
  assert.equal(early.games.length, 1);
  assert.equal(early.current, undefined);
  assert.equal(early.baseline, null);
  assert.equal(formCsv(early.query()), null);
});

test("window exports include stable links and selected evidence is limited to the chosen block", () => {
  const r = rollingForm(away)!;
  const query = r.query(r.prior.end);
  const summary = formCsv(query)!;
  assert.equal(summary.trim().split("\n").length, 29);
  assert.match(summary, /change_vs_previous_block/);
  assert.ok(summary.includes(r.source.sha256));
  query.set("detail", "games");
  const games = formCsv(query)!;
  assert.equal(games.trim().split("\n").length, 6);
  assert.ok(games.includes(r.prior.end));
  assert.ok(!games.includes(r.current.end));
  query.append("detail", "games");
  assert.equal(formCsv(query), null);
  query.set("detail", "unknown");
  assert.equal(formCsv(query), null);
});
