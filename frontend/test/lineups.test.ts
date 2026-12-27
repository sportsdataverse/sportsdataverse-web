import test from "node:test";
import assert from "node:assert/strict";
import { availableLineups, lineupParams, lineupPost, lineupRows, lineupView, type LineupView } from "../lib/lineups.ts";
import type { WorkspaceDeps } from "../lib/workspace.ts";

const base: LineupView = { league: "mbb", table: "lineup_seasons", team: "52", season: "2025", with: [], without: [] };
const unit = { player_1: "11", player_2: "12", player_3: "13", player_4: "14", player_5: "15", poss: 47, net_rtg: 4.2 };
const request = (body: unknown) => new Request("https://example.test", { method: "POST", body: JSON.stringify(body) });

function runner(payload: unknown, tier = "pro", owner = "a") {
  const paths: string[] = [];
  const deps: WorkspaceDeps = {
    enabled: true, owner: async () => "a",
    send: async call => {
      paths.push(call.path);
      assert.equal(call.owner, "a");
      return Response.json(call.path.endsWith("usage") ? { owner, tier, metered: true } : payload);
    },
  };
  return { deps, paths };
}

test("all five positions participate and incomplete units never qualify", () => {
  const q = { ...base, with: ["11", "15"], without: ["17"] };
  const rows = [unit, { ...unit, player_2: "17" }, { ...unit, player_4: null },
    { ...unit, player_4: "14", player_5: "14" }, { ...unit, player_1: "21" }];
  assert.deepEqual(lineupRows(q, rows), [unit]);
  assert.equal(lineupParams(q).get("n_players"), "5");
});

test("single player on/off preserves upstream efficiencies, totals, and missing rates", async () => {
  const q = { ...base, table: "player_on_off", with: ["11"] };
  const { deps, paths } = runner({ data: [{ player_id: "11", poss_on: 103, pts_on: 105, off_rtg_on: 101.94,
    poss_off: 48, pts_off: 47, off_rtg_off: null }] });
  const result = await lineupPost(request(q), deps);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("cache-control"), "private, no-store");
  assert.equal(paths.length, 2, "usage check and exactly one metered query");
  assert.match(paths[1], /workspace\/query\/mbb\/player_on_off\?/);
  assert.equal(new URL(paths[1], "https://example.test").searchParams.get("player_id"), "11");
  const { rows: [on, off] } = await result.json();
  assert.deepEqual([on.Group, on.poss, on.pts, on.off_rtg], ["With 11", 103, 105, 101.94]);
  assert.deepEqual([off.Group, off.poss, off.pts, off.off_rtg], ["Without 11", 48, 47, null]);
});

test("two-player groups follow provider orientation even when input order reverses", () => {
  const q: LineupView = { ...base, league: "wbb", table: "player_wowy", with: ["1", "2"] };
  const rows = lineupRows(q, [{ player_id_a: "2", player_id_b: "1", poss_both: 30, poss_a_only: 40,
    poss_b_only: 25, poss_neither: 5 }, { player_id_a: "5", player_id_b: "1" }]);
  assert.deepEqual(rows.map(r => [r.Group, r.poss]), [["Both", 30], ["2 only", 40], ["1 only", 25], ["Neither", 5]]);
});

test("stints allow date, opponent and starting margin, game filters use IDs", () => {
  const q = lineupView.parse({ ...base, table: "ncaa_lineups", team: "Team", opponent: "Other", date: "2025-02-28", score: "tied" });
  assert.equal(lineupParams(q).get("date"), "2025-02-28");
  const row = { ...unit, opponent: "Other", start_diff: 0 };
  assert.deepEqual(lineupRows(q, [row, { ...row, start_diff: null }, { ...row, opponent: "Else" }]), [row]);
  const game = lineupParams({ ...base, table: "game_lineups_used", game: "9", opponent: "23" });
  assert.equal(game.get("game_id"), "9");
  assert.equal(game.get("opp_team_id"), "23");
  assert.deepEqual(availableLineups(["pbp", "game_on_off"]), ["game_on_off"]);
});

test("invalid, unsupported or contradictory inputs never hit the API", async () => {
  const { paths, deps } = runner({});
  for (const patch of [{ with: ["11"], without: ["11"] }, { table: "player_wowy", with: ["1", "1"] },
    { table: "player_on_off", with: [] }, { with: ["1","2","3","4","5","6"] }, { table: "other" },
    { date: "2025-02-01" }, { score: "tied" }, { opponent: "12" }, { game: "99" },
    { table: "game_on_off", with: ["11"], opponent: "52" }, { league: "nba" }]) {
    assert.equal((await lineupPost(request({ ...base, ...patch }), deps)).status, 400);
  }
  assert.deepEqual(paths, []);
});

test("eligibility is checked on each request and partial results are refused", async () => {
  for (const [tier, owner] of [["free", "a"], ["plus", "a"], ["staff", "a"], ["scale", "b"]]) {
    const { deps, paths } = runner({}, tier, owner);
    assert.equal((await lineupPost(request(base), deps)).status, 403);
    assert.deepEqual(paths, ["/v1/me/usage"]);
  }
  for (const partial of [{ next: "another" }, { next_cursor: "another" }, { count: 2 }]) {
    const { deps } = runner({ data: [unit], ...partial }, "scale");
    assert.equal((await lineupPost(request(base), deps)).status, 422);
  }
});
