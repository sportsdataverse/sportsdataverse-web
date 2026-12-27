import test from "node:test";
import assert from "node:assert/strict";
import { availableSources, finderPath, finderPost, finderView, findRows, type FinderView } from "../lib/footballFinder.ts";
import type { WorkspaceDeps } from "../lib/workspace.ts";

const view: FinderView = {
  league: "nfl", source: "player", season: "2025", order: "pass_yds",
  direction: "desc", qualify: "pass_yds", minimum: "250", value: "",
};
function request(q: unknown) {
  return new Request("https://example.test/", { method: "POST", body: JSON.stringify(q) });
}
function runner(data: unknown[], tier = "plus", owner = "customer") {
  const paths: string[] = [];
  const deps: WorkspaceDeps = {
    enabled: true, owner: async () => "customer",
    send: async call => {
      assert.equal(call.owner, "customer");
      paths.push(call.path);
      return Response.json(call.path.endsWith("usage") ? { owner, metered: true, tier } : { data });
    },
  };
  return { paths, deps };
}

test("league and catalog control search options, including NFL-only coach games", () => {
  assert.deepEqual(availableSources("cfb", ["game_finder"]).map(s => s.unit), ["player", "team"]);
  assert.deepEqual(availableSources("nfl", ["passing", "player_box"]).map(s => s.table), ["passing"]);
  assert.deepEqual(availableSources("cfb", []), []);
  for (const patch of [{league: "cfb", source: "coach"}, {league: "cfb", order: "qb_hits"},
    {source: "../other"}, {order: "limit"}, {qualify: "order__gte"}, {value: "10&limit=50"}, {minimum: "NaN"}]) {
    assert.equal(finderView.safeParse({ ...view, ...patch }).success, false);
  }
});

test("shared player search restores threshold and direction, filtering before pagination", async () => {
  const url = new URL(finderPath(view), "https://example.test");
  const restored = finderView.parse(Object.fromEntries(url.searchParams));
  assert.deepEqual(restored, view);
  const fixture = Array.from({length: 31}, (_, i) => ({pass_yds: 248 + i}));
  const { deps, paths } = runner(fixture);
  const res = await finderPost(request(restored), deps);
  assert.equal(res.status, 200);
  assert.equal(paths.length, 2);
  assert.match(paths[1], /workspace\/query\/nfl\/game_finder\?unit=player&season_from=2025&season_to=2025&order=-pass_yds&limit=500&pass_yds__gte=250/);
  const { rows } = await res.json();
  assert.equal(rows.length, 29);
  assert.equal(rows[24].pass_yds, 254);
  assert.equal(rows[25].pass_yds, 253);
  assert.equal(rows.at(-1).pass_yds, 250);
});

test("coach name survives encoding and all matches are ordered before the second page", async () => {
  const q = { ...view, source: "coach", value: "O'Neil & Co", qualify: "pts", minimum: "17", order: "opp_pts", direction: "asc" };
  const { deps, paths } = runner(Array.from({ length: 27 }, (_, i) => ({ pts: 19, opp_pts: 29 - i })));
  const r = await finderPost(request(q), deps);
  assert.equal((await r.json()).rows[25].opp_pts, 28);
  assert.equal(new URL(paths[1], "https://example.test").searchParams.get("coach_id"), q.value);
});

test("string yards are numeric, missing scores do not turn into zeros, partial searches fail closed", async () => {
  const q = { ...view, source: "espn_player_box", order: "passingYards", qualify: "passingYards", minimum: "0" };
  const rows = findRows(["99", "300", "0", null, "", "-"].map(passingYards => ({ passingYards })), q);
  assert.deepEqual(rows.map(r => r.passingYards), ["300", "99", "0"]);
  const r = await finderPost(request(q), runner(Array(5000).fill({passingYards: "1"})).deps);
  assert.equal(r.status, 422);
});

test("incomplete envelope with a next page never produces a ranking", async () => {
  const { deps } = runner([]);
  const send = deps.send;
  deps.send = call => call.path.endsWith("usage") ? send(call) :
    Promise.resolve(Response.json({ data: [{ pass_yds: 301 }], next: "continuation" }));
  assert.equal((await finderPost(request(view), deps)).status, 422);
});

test("a suspended plan or mismatched owner never spends a finder call", async () => {
  for (const [tier, owner] of [["free", "customer"], ["pro", "other"], ["unknown", "customer"]]) {
    const { paths, deps } = runner([], tier, owner);
    const res = await finderPost(request(view), deps);
    assert.equal(res.status, 403);
    assert.deepEqual(paths, ["/v1/me/usage"]);
    assert.equal(res.headers.get("cache-control"), "private, no-store");
  }
});
