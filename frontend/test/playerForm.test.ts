import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appearances, formReport, reportCsv, situations } from "../lib/playerForm.ts";
import { formPost } from "../lib/playerFormApi.ts";
import type { WorkspaceDeps } from "../lib/workspace.ts";

const selection = { league: "nba", season: 2026, player: "4066259" } as const;
const game = (day: number, pts: number, made: number, attempts: number) => ({
  game_id: day, game_date: "2026-01-0" + day, season: 2026, athlete_id: 4066259,
  points: pts, field_goals_made: made, field_goals_attempted: attempts,
  did_not_play: false, starter: day % 2 === 1,
});
const boxes = [
  game(5, 5, 2, 5), game(3, 14, 7, 9), { ...game(2, 0, 0, 0), did_not_play: true },
  game(1, 2, 1, 1), game(4, 0, 0, 0),
];

test("rolling windows are chronological, exclude DNP and weight by attempts", () => {
  const games = appearances(selection, boxes, []);
  const report = formReport(selection, games, 3, "All")!;
  assert.deepEqual(report.trend, [
    { Through: "2026-01-04", Points: 16, Made: 8, Attempts: 10, "FG%": 80 },
    { Through: "2026-01-05", Points: 19, Made: 9, Attempts: 14, "FG%": 64.3 },
  ]);
  assert.equal(formReport(selection, games, 3, "Starts")!.trend[0].Points, 21);
  assert.equal(formReport(selection, games, 1, "Bench")!.trend[0]["FG%"], null);
  assert.equal(formReport(selection, games, 5, "All"), null);
  assert.ok(report.zones.every(z => z.Attempts === 0 && z["FG%"] === null));
  const csv = reportCsv(selection, games, 3, "All");
  assert.match(csv, /"window","situation"/);
  assert.ok(csv.split("\r\n").slice(1).every(line => line.includes('"3","All"')));
});

test("unsupported filters, duplicate games and cross-player rows never run", () => {
  const games = appearances(selection, [{...boxes[0], starter: null, points: null}], []);
  assert.deepEqual(situations(games), ["All"]);
  assert.throws(() => formReport(selection, games, 1, "Starts"));
  assert.equal(formReport(selection, games, 1, "All")!.trend[0].Points, null);
  assert.throws(() => appearances(selection, [...boxes, boxes[0]], []));
  assert.throws(() => appearances(selection, [{...boxes[0], athlete_id: "2"}], []));
});

test("the NBA fixture retains 15 mapped attempts and 4 makes, excludes free throws and earlier windows", () => {
  const data = JSON.parse(readFileSync(new URL("./fixtures/shots/nba-401873201.json", import.meta.url), "utf8")).data;
  const rows = data.filter((s: { athlete_id_1: number }) => String(s.athlete_id_1) === selection.player)
    .map((r: Record<string, unknown>) => ({...r, season: 2026}));
  const box = { ...game(3, 9, 4, 15), game_id: 401873201 };
  const games = appearances(selection, [box, boxes[0]], rows);
  assert.equal(formReport(selection, games, 1, "All")!.mapped, 0);
  const result = formReport(selection, games.slice(0, 1), 1, "All")!;
  assert.equal(result.mapped, 15);
  assert.equal(result.bins.reduce((sum,b) => sum + b.n, 0), 15);
  assert.equal(result.zones.reduce((sum,b) => sum + b.Made, 0), 4);
});

const request = (body: unknown = selection) => new Request("https://example.org", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});

test("owner, tier, filters and result limits guard both calls", async () => {
  let tier = "free", owner = "a", data = boxes;
  const calls: string[] = [];
  const deps: WorkspaceDeps = { enabled: true, owner: async () => "a", send: async call => {
    assert.equal(call.owner, "a");
    if (call.path === "/v1/me/usage") return Response.json({owner, tier, metered: true});
    calls.push(call.path);
    return Response.json({data: call.path.includes("player_box") ? data : []});
  }};
  assert.equal((await formPost(request(), deps)).status, 403);
  tier = "plus"; owner = "other";
  assert.equal((await formPost(request(), deps)).status, 403);
  owner = "a";
  assert.equal((await formPost(request({...selection, situation: "clutch"}), deps)).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await formPost(request(), deps)).status, 200);
  assert.equal(calls.length, 2);
  assert.match(calls[0], /workspace\/query\/nba\/player_box\?season=2026&athlete_id=4066259/);
  assert.match(calls[1], /workspace\/query\/nba\/shots\?season=2026&athlete_id_1=4066259/);
  data = Array(250).fill(boxes[0]);
  assert.equal((await formPost(request(), deps)).status, 422);
  assert.equal(calls.length, 3);
  for (const partial of ["player_box", "shots"]) {
    const truncated = { ...deps, send: async ({path}: Parameters<WorkspaceDeps["send"]>[0]) =>
      Response.json(path.includes("/usage") ? {owner, tier, metered:true} :
        {data:path.includes("player_box") ? boxes : [], next:path.includes(partial) ? "more" : null}) };
    assert.equal((await formPost(request(), truncated)).status, 422);
  }
});
