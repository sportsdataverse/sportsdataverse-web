import test from "node:test";
import assert from "node:assert/strict";
import { compareExample, template } from "../lib/sqlTemplate.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";
import { warehousePost } from "../lib/warehouseQuery.ts";

test("cross-season SQL round-trips with its two approved sources", () => {
  const saved = { version: 1, file: "2025.csv", comparison: "2024.parquet", sql: compareExample };
  assert.deepEqual(template.parse(JSON.parse(JSON.stringify(saved))), saved);
  for (const patch of [{ comparison: "2025.parquet" }, { file: "other.csv" }, { sql: "DROP TABLE stats" }]) {
    assert.equal(template.safeParse({...saved, ...patch}).success, false);
  }
});

test("the warehouse builder accepts structured parameters only and rechecks Developer limits", async () => {
  const query = {...initialQuery("nba", "player_season_box_rates"), order: "pts", column: "minutes", value: "500", operator: "gte", descending: true };
  const calls: string[] = [];
  const run = (tier: string, used: number, extra = {}) =>
    warehousePost(new Request("https://example.test/", { method: "POST",
      headers: { "sec-fetch-site": "same-origin", "content-type": "application/json" },
      body: JSON.stringify({query, season: "2025", ...extra}) }), {
      enabled: true, owner: async () => "owner",
      send: async ({ path, owner }) => {
        if (path.endsWith("/usage")) return Response.json({ owner, tier, metered: true, used, quota: 10 });
        calls.push(path);
        return Response.json({data: [{minutes: 600, pts: 124}]});
      },
    });
  assert.equal((await run("plus", 1)).status, 403);
  assert.equal((await run("pro", 10)).status, 429);
  assert.equal((await run("pro", 1, {sql: compareExample})).status, 400);
  assert.equal((await run("pro", 1, {query: {...query, limit: 251}})).status, 400);
  assert.equal((await run("pro", 1)).status, 200);
  assert.deepEqual(calls, ["/v1/me/workspace/query/nba/player_season_box_rates?limit=25&minutes__gte=500&order=-pts&season=2025"]);
});
