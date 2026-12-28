import assert from "node:assert/strict";
import test from "node:test";
import { historyPost } from "../lib/history/index.ts";
import { catalog } from "../lib/history/catalog.ts";
import type { Panel } from "../lib/history/read.ts";

function sample(name: string) {
  return Object.fromEntries(Object.entries(catalog[name].fields).map(([k, f]) => [k, f.initial ?? f.options?.[0] ?? ""]));
}

function request(name: string, params: Record<string, string>, tier = "plus", labs = true) {
  return historyPost(new Request("https://example.test", { method: "POST", body: JSON.stringify({ name, params }) }),
    { enabled: true, owner: async () => "gh:42", send: async call => {
      assert.equal(call.path, "/v1/me/usage");
      return Response.json({ owner: call.owner, tier, metered: true });
    } }, false, labs);
}

async function panels(name: string, changes: Record<string, string> = {}): Promise<Panel[]> {
  const res = await request(name, { ...sample(name), ...changes });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Cache-Control")!, /no-store/);
  return (await res.json()).panels;
}

test("role evidence is versioned, order independent and scoped to a competition and season", async () => {
  const [panel] = await panels("roles");
  assert.match(panel.title, /v1/);
  const a = panel.rows.find(r => r.Player === "A")!;
  assert.equal(a.Role, "Playmaker");
  assert.equal(a["Assist %"], 31);
  assert.match(String(a.Evidence), /Assist/);
  assert.equal(panel.rows.find(r => r.Player === "C")!.Role, "Insufficient sample");
  const records = JSON.parse(sample("roles").dataset);
  records.push({ ...records[0], competition: "Hill" }, { ...records[0], season: 2024 });
  assert.deepEqual(await panels("roles", { dataset: JSON.stringify(records.reverse()) }), [panel]);
});

test("roles enforce paid access, minutes, indicator bounds and rule precedence", async () => {
  const q = sample("roles");
  assert.equal((await request("roles", q, "free")).status, 403);
  assert.equal((await request("roles", q, "plus", false)).status, 404);
  const records = JSON.parse(q.dataset);
  const row = { ...records[0], assistPct: 25, usagePct: 25, minutes: 300, threePct: null };
  const [panel] = await panels("roles", { dataset: JSON.stringify([row]) });
  assert.equal(panel.rows[0].Role, "Playmaker");
  assert.equal((await request("roles", { ...q, dataset: JSON.stringify([row, row]) })).status, 422);
  assert.equal((await request("roles", { ...q, dataset: JSON.stringify([{ ...row, threePct: 101 }]) })).status, 400);
});

test("annual changes combine transfers before filtering and count one matched player season", async () => {
  const [cohorts, players] = await panels("development", { minGames: "18" });
  assert.equal(players.rows.length, 5);
  assert.equal(players.rows[1].PPG, 15);
  assert.equal(players.rows[1].Change, 3);
  assert.equal(cohorts.rows[1]["Matched seasons"], 1);
  assert.equal(cohorts.rows[2]["Matched seasons"], 2);
  assert.equal(cohorts.plot!.points[2].y, 0.5);
  const [ages, known] = await panels("development", { group: "Age" });
  assert.equal(known.rows.length, 3);
  assert.equal(ages.plot!.points[2].y, 1.5);
  const [years] = await panels("development", { group: "Experience" });
  assert.equal(years.plot!.points[2].x, 3);
});

test("missing seasons break the curve and inconsistent transfers fail", async () => {
  const q = sample("development");
  const records = JSON.parse(q.dataset);
  const [gaps, players] = await panels("development", { dataset: JSON.stringify([records[0], records[3]]) });
  assert.deepEqual(gaps.plot!.points.map(p => p.y), [null, null, null]);
  assert.equal(players.rows[1].Change, null);
  records[2].age++;
  assert.equal((await request("development", { ...q, dataset: JSON.stringify(records) })).status, 422);
  const [limited] = await panels("development", { minMinutes: "500" });
  assert.equal(limited.rows[0]["Matched seasons"], 0);
});

test("era adjustments use league-season population scores and preserve the raw distribution and rule changes", async () => {
  const q = sample("eras");
  const data = JSON.parse(q.dataset);
  data.rates.push({ ...data.rates[0], league: "Other", rate: 100 });
  const [season, peers] = await panels("eras", { dataset: JSON.stringify(data) });
  assert.equal(season.rows[0]["Standard score"], 2);
  assert.equal(season.rows[0].SD, 2);
  assert.equal(season.rows[0].Sample, 5);
  assert.equal(season.rows[0].Raw, 15);
  assert.equal(season.plot!.points[1].event, "Shorter shot clock");
  assert.equal(peers.rows.length, 15);
  const [later] = await panels("eras", { from: "2023" });
  assert.deepEqual(later.rows[0], season.rows[1]);
});

test("flat peers, missing IDs and seasons suppress scores while retaining available rates", async () => {
  const q = sample("eras");
  const data = JSON.parse(q.dataset);
  for (const r of data.rates) r.rate = 0.1;
  const [flat] = await panels("eras", { dataset: JSON.stringify(data), to: "2025" });
  assert.ok(flat.rows.every(r => r["Standard score"] === null));
  assert.equal(flat.rows[0].Raw, 0.1);
  assert.equal(flat.rows[3].Raw, null);
  assert.equal(flat.rows[3].SD, null);
  const [absent] = await panels("eras", { id: "Missing" });
  assert.ok(absent.rows.every(r => r.Raw === null && r["Standard score"] === null));
  assert.equal((await request("eras", { ...q, from: "2025" })).status, 422);
  data.rates.push(data.rates[0]);
  assert.equal((await request("eras", { ...q, dataset: JSON.stringify(data) })).status, 422);
});

test("Wilson bounds and sample planning respond to confidence and precision", async () => {
  const [estimate, plan] = await panels("reliability");
  const r = estimate.rows[0];
  assert.equal(r.Attempts, 100);
  assert.equal(r["Rate %"], 50);
  assert.equal(Number(r["Lower %"]).toFixed(1), "40.4");
  assert.equal(Number(r["Upper %"]).toFixed(1), "59.6");
  assert.match(estimate.note!, /independent/);
  const target = Number(plan.rows[0]["Required attempts"]);
  assert.equal(plan.rows[0]["Additional attempts"], target - 100);
  const [wider] = await panels("reliability", { confidence: "99" });
  assert.ok(Number(wider.rows[0]["Upper %"]) > 59.6);
  const [, precise] = await panels("reliability", { margin: "2.5" });
  assert.ok(Number(precise.rows[0]["Required attempts"]) > target);
  for (const n of [target - 1, target]) {
    const [interval] = await panels("reliability", { attempts: String(n), successes: String(Math.floor(n / 2)) });
    const width = Number(interval.rows[0]["Upper %"]) - Number(interval.rows[0]["Lower %"]);
    assert.equal(width <= 10, n === target);
  }
});

test("zero attempts withhold estimates, extreme rates stay bounded and invalid counts fail", async () => {
  const [none] = await panels("reliability", { attempts: "0", successes: "0" });
  for (const key of ["Rate %", "Lower %", "Upper %"]) assert.equal(none.rows[0][key], null);
  assert.equal((await panels("reliability", { successes: "0" }))[0].rows[0]["Lower %"], 0);
  assert.equal((await panels("reliability", { successes: "100" }))[0].rows[0]["Upper %"], 100);
  const [rare] = await panels("reliability", { successes: "1", attempts: "999999999" });
  assert.ok(Number(rare.rows[0]["Lower %"]) > 0);
  const q = sample("reliability");
  assert.equal((await request("reliability", { ...q, attempts: "49" })).status, 422);
  assert.equal((await request("reliability", { ...q, successes: "1.5" })).status, 400);
  assert.equal((await request("reliability", { ...q, margin: "0" })).status, 400);
});
