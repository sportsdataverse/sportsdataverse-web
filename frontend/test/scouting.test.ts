import assert from "node:assert/strict";
import test from "node:test";
import { historyPost } from "../lib/history/index.ts";
import { catalog } from "../lib/history/catalog.ts";
import type { Panel } from "../lib/history/read.ts";

function sample(name: string) {
  return Object.fromEntries(Object.entries(catalog[name].fields).map(([k, v]) => [k, v.initial ?? v.options?.[0] ?? ""]));
}
function request(name: string, changes: Record<string,string> = {}, tier = "pro", labs = true) {
  const params = { ...sample(name), ...changes };
  return historyPost(new Request("https://example.org", { method: "POST", body: JSON.stringify({ name, params }) }),
    { enabled: true, owner: async () => "gh:7", send: async call => {
      assert.equal(call.path, "/v1/me/usage");
      return Response.json({ owner: call.owner, metered: true, tier });
    } }, false, labs);
}
async function panels(name: string, changes: Record<string,string> = {}): Promise<Panel[]> {
  const res = await request(name, changes);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control")!, /no-store/);
  return (await res.json()).panels;
}

test("the closest ineligible player is excluded before ranking and gaps use equal minutes", async () => {
  const [p] = await panels("replacements");
  assert.deepEqual(p.rows.map(r => r.Player), ["B","D"]);
  assert.equal(p.rows[0].Shortfall, 2);
  assert.equal(p.rows[0]["Projected points"], 8);
  assert.equal(p.rows[1]["Point change"], 1);
  assert.equal((await panels("replacements", { minutes: "30" }))[0].rows[0].Shortfall, 3);
  assert.deepEqual((await panels("replacements", { team: "Hill", position: "F" }))[0].rows, []);
  assert.equal((await panels("replacements", { position: "F" }))[0].rows[0].Player, "D");
});
test("replacement candidates must be available, unique and behind Developer access", async () => {
  const pool = JSON.parse(sample("replacements").dataset);
  pool.candidates[0].available = false;
  assert.equal((await panels("replacements", { dataset: JSON.stringify(pool) }))[0].rows.length, 1);
  pool.candidates.push(pool.candidates[0]);
  assert.equal((await request("replacements", { dataset: JSON.stringify(pool) })).status, 422);
  assert.equal((await request("replacements", {}, "plus")).status, 403);
  assert.equal((await request("replacements", {}, "pro", false)).status, 404);
  assert.equal((await request("replacements", { minutes: "0" })).status, 400);
});

test("compatibility is symmetric and weights joint scoring by possessions", async () => {
  const pair = await panels("compatibility");
  assert.deepEqual(await panels("compatibility", { first: "B", second: "A" }), pair);
  assert.equal(pair[0].rows[0].Compatibility, 38.5);
  assert.equal(pair[1].rows[0].Possessions, 40);
  assert.equal(pair[1].rows[0]["Points per 100"], 115);
  const separate = await panels("compatibility", { second: "C" });
  assert.equal(separate[1].rows[0].Possessions, 0);
  assert.equal(separate[1].rows[0]["Points per 100"], null);
  assert.equal(separate[2].plot?.points.length, 2);
});
test("compatibility rejects duplicate stints, impossible profiles and invalid pairs", async () => {
  const q = JSON.parse(sample("compatibility").dataset);
  const run = () => request("compatibility", { dataset: JSON.stringify(q) });
  q.stints.push(q.stints[0]);
  assert.equal((await run()).status, 422);
  q.stints.pop();
  q.profiles[0].rim = 51;
  assert.equal((await run()).status, 400);
  assert.equal((await request("compatibility", { first: "B" })).status, 422);
  assert.equal((await request("compatibility", { second: "Missing" })).status, 422);
  assert.equal((await request("compatibility", {}, "plus")).status, 403);
});

test("anomalies rank unusual rates, expose filters and use midranks for ties", async () => {
  const [p] = await panels("anomalies");
  assert.equal(p.rows[0].ID, "G8");
  assert.equal(p.rows[0].Flag, "High");
  assert.match(String(p.rows[0].Cohort), /Points per possession.*Bay.*Position G.*2025-01-01.*2025-01-31.*30 attempts.*8 observations/);
  assert.equal(p.rows.find(r => r.ID === "G2")!.Percentile, 37.5);
  assert.equal(p.rows.find(r => r.ID === "G3")!.Percentile, 37.5);
  assert.equal(p.plot!.points.length, 8);
  assert.match(p.note!, /1 missing and 1 below/);
  const source = JSON.parse(sample("anomalies").dataset);
  assert.deepEqual((await panels("anomalies", { dataset: JSON.stringify(source.reverse()) }))[0], p);
});
test("small cohorts suppress observations and low-sample outliers stay out of the distribution", async () => {
  const filters: Record<string, string>[] = [
    { floor: "9" }, { minimum: "46" }, { to: "2025-01-16" }, { position: "F" }, { competition: "Hill" },
  ];
  for (const filter of filters) {
    const [p] = await panels("anomalies", filter);
    assert.equal(p.rows.length, 0);
    assert.equal(p.plot, undefined);
  }
  assert.equal((await request("anomalies", {}, "plus")).status, 403);
  assert.equal((await request("anomalies", { floor: "1" })).status, 400);
  const source = JSON.parse(sample("anomalies").dataset);
  for (const row of source) row.value = 1.1;
  const [constant] = await panels("anomalies", { dataset: JSON.stringify(source) });
  assert.ok(constant.rows.every(r => r.Flag === null && r["Standard score"] === null));
});
