import test from "node:test";
import assert from "node:assert/strict";
import { historyPost } from "../lib/history/index.ts";
import type { Row } from "../lib/workspaceQuery.ts";

export function fixture(tables: Record<string, Row[]>, tier = "plus", features = ["game_reports", "transfer_portal"]) {
  const paths: string[] = [];
  const post = (name: string, params: unknown, approved = false) => historyPost(
    new Request("https://example.test", { method: "POST", body: JSON.stringify({ name, params }) }),
    { enabled: true, owner: async () => "gh:123", send: async call => {
      paths.push(call.path);
      if (call.path === "/v1/me/usage") return Response.json({ owner: call.owner, tier, features, metered: true });
      if (call.path.endsWith("/tables")) return Response.json({ tables: Object.keys(tables) });
      const url = new URL(call.path, "https://example.test");
      const rows = tables[url.pathname.split("/").pop()!] ?? [];
      const filters = Array.from(url.searchParams.entries()).filter(([k]) => !["select","limit"].includes(k));
      return Response.json({ data: rows.filter(r => filters.every(([k,v]) => String(r[k]) === v)) });
    } }, approved);
  return { post, paths };
}

test("NBA reports require independent source, plan, feature and catalog approval", async () => {
  const tables = { schedule: [{ game_id: "002001", game_date: "2025-02-02", home_team_abbreviation: "BOS",
    away_team_abbreviation: "NYK", home_wl: "W", away_wl: "L", season: 2025 }],
    game_flow: [{ game_id: "002001", season: 2025, team_id: 12, pts: 120, opp_pts: 90, lead_sec: 500, tied_sec: 0,
      trail_sec: 0, largest_lead: 31, lead_changes: 0, hidden: "private" }] };
  const p = { date: "2025-02-02", team: "BOS", opponent: "NYK", table: "game_flow" };
  const { paths, post } = fixture(tables);
  assert.equal((await post("games", p)).status, 403);
  assert.equal(paths.length, 0);
  assert.equal((await fixture(tables, "free").post("games", p, true)).status, 403);
  assert.equal((await fixture(tables, "plus", []).post("games", p, true)).status, 403);
  assert.equal((await fixture({ schedule: tables.schedule }).post("games", p, true)).status, 403);
  const [panel] = (await (await post("games", p, true)).json()).panels;
  assert.match(panel.curl, /game_id=002001/);
  assert.equal(panel.rows[0].lead_changes, 0);
  assert.ok(!JSON.stringify(panel).includes("private"));
  const empty = await fixture({ ...tables, game_flow: [] }).post("games", p, true);
  assert.match((await empty.json()).panels[0].note, /unavailable/);
});

test("transfer records stay source-specific and exclude unsupported event fields", async () => {
  const entry = { season: 2024, player_key: 123, name: "Alex", from_school: "Sample", to_school: null,
    status: "entered", entered_at: null, withdrawn_at: null, committed_at: null, source: "A" };
  const event = { ...entry, field: "status", observed_at: "2024-03-01", baseline: false, old: null };
  const { post } = fixture({
    portal_entries: [entry, { ...entry, player_key: null }],
    portal_events: [
      { ...event, observed_at: "2024-03-02", new: "reentered" },
      { ...event, observed_at: "2024-03-01", new: "withdrawn" },
      { ...event, source: "B", new: "wrong person" },
      { ...event, field: "nil_value", new: "private" },
    ],
  });
  const p = { league: "mbb", season: "2024", school: "sample" };
  const [entries, events] = (await (await post("portal", p)).json()).panels;
  assert.equal(entries.rows[1].Timeline, "Unmatched");
  assert.deepEqual(events.rows.map((r: Row) => [r.Timeline, r.Current]), [[1, "withdrawn"], [1, "reentered"]]);
  assert.equal((await fixture({}, "plus", []).post("portal", p)).status, 403);
});

test("final NBA games replay overtime in order and preserve gaps", async () => {
  const game = { game_id: 3, home_abbreviation: "AAA", away_abbreviation: "BBB", game_date: "2025-01-02", status_type_completed: true };
  const pbp = [4, 2, 1, 3].map(n => ({
    game_id: 3, period_number: n > 2 ? 5 : 4, game_play_number: n, home_score: 50, away_score: 50, text: "", clock_display_value: "0:30",
  }));
  const play_wp = pbp.map(p => ({ ...p, home_win_prob: [0, .4, null, .2, .6][p.game_play_number], wp_regime: "test" }));
  const reply = await fixture({ schedule: [game], pbp, play_wp }).post("probability", { ids: "3" });
  const [replay, swings] = (await reply.json()).panels;
  assert.deepEqual(replay.plot.points.map((p: Row) => p.y), [40, null, 20, 60]);
  assert.deepEqual(swings.rows.map((r: Row) => r["Swing (pp)"]), [40]);
  const denied = fixture({ schedule: [{ ...game, status_type_completed: false }], pbp });
  assert.equal((await denied.post("probability", { ids: "3" })).status, 422);
  assert.equal(denied.paths.some(path => path.includes("/pbp?")), false);
});

test("four-team comparisons retain weights, axes, dates and full reference population", async () => {
  const ratings = [1,2,3,4,5].flatMap(team => [2024,2025].map(season =>
    ({ team_id: String(team), season, games: team, adj_o: 100 + team, adj_d: 99 })));
  const p = { source: "mbb teams", ids: "1,2,3,4", season: "2024", years: "2", minimum: "1",
    a: "adj_o", b: "adj_d", wa: "1", wb: "-1", x: "Season", y: "Custom" };
  const { post } = fixture({ ratings });
  const run = async (q: unknown) => (await post("ratings", q)).json();
  const first = await run(p);
  assert.deepEqual(first, await run(Object.fromEntries(new URLSearchParams(p))));
  assert.equal(first.panels[0].plot.points.length, 8);
  assert.equal(first.panels[0].rows[0].Custom, 1);
  assert.equal(first.panels[0].rows[0]["Reference N"], 5);
  assert.equal((await post("ratings", { ...p, b: "adj_tempo" })).status, 422);
  assert.equal((await post("ratings", { ...p, wa: "0", wb: "0" })).status, 422);
});

test("starter percentiles exclude reserves and missing values without losing zeros", async () => {
  const player_box = [1,2,3,4].map(id => ({ game_id: 5, athlete_id: id, athlete_display_name: "P" + id,
    starter: id !== 4, did_not_play: false, minutes: 5, field_goals_made: 0, field_goals_attempted: 2, steals: 0, blocks: null }));
  const player_game_expected_box = player_box.map(r => ({ ...r, pts: [null, 0, 10, null, 99][r.athlete_id],
    pts_exp: 3, ast: 1, ast_exp: null, reb: 1, reb_exp: 0, rate_games: 3 }));
  const response = await fixture({ player_box, player_game_expected_box, pbp: [], schedule: [
    { game_id: 5, status_type_completed: true }] }).post("skills", { game: "5", athlete: "1" });
  const [metrics, defense] = (await response.json()).panels;
  assert.equal(metrics.rows[0]["Expected − actual"], 3);
  assert.equal(metrics.rows[0]["Actual percentile"], 50);
  assert.match(metrics.note, /Small/);
  assert.equal(defense.rows[0]["Attempts inside 4 ft"], null);
  assert.equal(defense.rows[0]["FG %"], 0);
});

test("coach tenures align and career pass rates change with both filtered totals", async () => {
  const assignment = { season: 2020, games: 1, pos_team: "A", pos_team_id: 12, coach: "A", role: "Interim", plays: 10, passes: 4 };
  const { post } = fixture({ coach_tendencies: [assignment, { ...assignment, coach: "B", pos_team_id: 13 },
    { ...assignment, season: 2021, plays: 20, passes: 14 }], team_talent: [], player_seasons_wide: [], schedule: [] });
  const run = async (years: string) => (await (await post("coaches", { first: "A", second: "B", season: "2020", years })).json()).panels;
  const [seasons, career] = await run("2");
  assert.equal(seasons.rows[0].Interim, "Yes");
  assert.equal(seasons.rows[3].Team, "No assignment");
  assert.equal(career.rows[0].Plays, 30);
  assert.equal(career.rows[0]["Pass %"], 60);
  assert.equal((await run("1"))[1].rows[0]["Pass %"], 40);
});

test("roster movement counts each returning player once and keeps unknown departures", async () => {
  const rosters = [[2023,1],[2023,2],[2023,3],[2024,1],[2024,4],[2024,5]].map(([season, athlete_id]) =>
    ({ season, team_id: 8, athlete_id: String(athlete_id) }));
  const player_box = rosters.map(r => ({ ...r, athlete_id: Number(r.athlete_id), game_id: r.season,
    minutes: 10, starter: true, did_not_play: false }));
  const { post } = fixture({ rosters, player_box, ratings: [] });
  const notes = [{ season: 2024, id: "2", kind: "graduate" }, { season: 2024, id: "4", kind: "transfer in" },
    { season: 2024, id: "5", kind: "recruit", stars: 4 }];
  const p = { league: "mbb", season: "2024", team: "8", years: "1", classifications: JSON.stringify(notes) };
  const [summary, movement] = (await (await post("continuity", p)).json()).panels;
  assert.equal(summary.rows[0]["Returning %"], 33.333);
  assert.equal(summary.rows[0]["Returning starters"], 1);
  assert.equal(summary.rows[0]["Minutes per star"], 2.5);
  assert.equal(movement.rows[2].Classification, "Unknown");
  assert.equal((await post("continuity", { ...p, classifications: JSON.stringify([...notes, notes[0]]) })).status, 422);
});

test("seeded playoff runs honor locks and ignore later results and revised ratings", async () => {
  const { catalog } = await import("../lib/history/catalog.ts");
  const defaults = catalog.simulation.fields;
  const p = { dataset: defaults.dataset.initial!, locks: defaults.locks.initial!, bracket: "1-4,2-3",
    seed: "123", cutoff: "2025-01-01T00:00:00Z" };
  const { post, paths } = fixture({}, "pro");
  const response = await post("simulation", p);
  const first = await response.json();
  assert.equal(first.panels[0].rows[1].Wins, 1);
  assert.equal(first.panels[0].rows[0].Wins, 0);
  assert.deepEqual((await (await post("simulation", p)).json()), first);
  const data = JSON.parse(p.dataset);
  data.games[1].result = { winner: "A", observed: "2025-01-03T00:00:00Z", available: "2025-01-04T00:00:00Z" };
  data.ratings.push({ ...data.ratings[0], elo: 3000, available: "2025-01-05T00:00:00Z" });
  assert.deepEqual(await (await post("simulation", { ...p, dataset: JSON.stringify(data) })).json(), first);
  assert.equal((await post("simulation", { ...p, locks: '[{"game":"g0","winner":"A"}]' })).status, 422);
  assert.equal((await fixture({}).post("simulation", p)).status, 403);
  assert.ok(paths.every(path => path === "/v1/me/usage"));
});
