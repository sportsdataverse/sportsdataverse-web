import test from "node:test";
import assert from "node:assert/strict";
import { guideSeasons, matchupPlan } from "../lib/matchupPlan.ts";
import { SITE } from "../lib/metadata.ts";
import { lookup } from "../lib/publicLookup.ts";
import { releases } from "../lib/publicQuality.ts";
import { sqlExampleLink, sqlStart } from "../lib/sqlExamples.ts";
import { sqlTeams } from "../lib/sqlTeams.ts";

test("every guide selection opens matching game logs, comparison queries and source reports", () => {
  for (const season of guideSeasons) {
    for (const [i, first] of sqlTeams.entries()) {
      const other = sqlTeams[(i + 1) % sqlTeams.length];
      const plan = matchupPlan({ season, team: first.code, opponent: other.code })!;
      const params = (href: string) => new URL(href, SITE).searchParams;
      assert.deepEqual(matchupPlan(Object.fromEntries(params(plan.path))), plan);
      assert.equal(plan.games.length, 3);
      const [meetings, home, away] = plan.games.map(g => params(g.href));
      assert.equal(meetings.get("opponent"), other.name);
      assert.equal(meetings.get("team"), first.name);
      for (const [j, game] of [home, away].entries()) {
        assert.equal(game.get("team"), j ? other.name : first.name);
        assert.equal(game.get("exact"), "1");
        assert.equal(game.get("season"), season);
        assert.equal(game.has("opponent"), false);
      }
      assert.equal(plan.stats.length, 3);
      for (const { href } of plan.stats) {
        const q = params(href);
        const result = sqlStart(q.get("file")!, q.get("example")!, q.get("team")!, q.get("opponent")!);
        assert.equal(result.file, season + ".csv");
        assert.equal(result.example.pair?.team.code, first.code);
        assert.equal(result.example.pair?.opponent.code, other.code);
        assert.equal(sqlExampleLink(result.file, result.example.sql, result.example), href);
      }
      assert.equal(plan.checks.length, 2);
      for (const { href } of plan.checks) {
        const q = params(href);
        assert.equal(q.get("season"), season);
        const source = releases.find(r => r.slug === q.get("dataset") && String(r.year) === season)!;
        assert.ok(plan.notes.includes(source.url) && plan.notes.includes(source.sha256));
      }
      for (const { href } of [...plan.games, ...plan.stats, ...plan.checks]) assert.ok(plan.notes.includes(SITE + href));
    }
  }
});

test("head-to-head games are a subset of the selected season in each team log", () => {
  const plan = matchupPlan({ team: "BOS", opponent: "MIA", season: "2025" })!;
  const [meetings, a, b] = plan.games.map(g => lookup(new URL(g.href, SITE).searchParams));
  assert.equal(meetings.length, 4);
  assert.ok(a.length > meetings.length && b.length > meetings.length);
  assert.ok(meetings.every(r => a.includes(r) && b.includes(r)));
});

test("checklist rejects duplicate inputs, unknown teams, same-team comparisons and unsupported seasons", () => {
  assert.equal(matchupPlan({ team: "GS", season: "2024" }), null);
  for (const invalid of [{ team: "MIA" }, { team: ["BOS"] }, { season: ["2024", "2025"] },
    { season: "2023" }, { team: "" }, { opponent: "https://example.org" }]) {
    assert.equal(matchupPlan({ team: "BOS", opponent: "MIA", season: "2025", ...invalid }), null);
  }
});

test("2026 coverage differences follow the teams into downloaded notes", () => {
  const pair = { team: "BOS", opponent: "MIA" };
  const plan = matchupPlan({ ...pair, season: "2026" })!;
  assert.match(plan.note, /\b7\b/);
  assert.match(plan.note, /\b82\b/);
  assert.ok(plan.notes.includes(plan.note));
  assert.equal(matchupPlan({ ...pair, season: "2025" })!.note, "");
});
