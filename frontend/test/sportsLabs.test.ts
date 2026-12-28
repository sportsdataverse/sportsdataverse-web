import assert from "node:assert/strict";
import test from "node:test";
import { historyPost } from "../lib/history/index.ts";
import { catalog } from "../lib/history/catalog.ts";

function sample(name: string) {
  return Object.fromEntries(Object.entries(catalog[name].fields).map(([k, f]) => [k, f.initial ?? f.options?.[0] ?? ""]));
}

function report(name: string, params: Record<string, string>, tier = "plus", labs = true) {
  return historyPost(new Request("https://example.test", { method: "POST", body: JSON.stringify({ name, params }) }),
    { enabled: true, owner: async () => "gh:42", send: async call => {
      assert.equal(call.path, "/v1/me/usage");
      return Response.json({ owner: call.owner, tier, metered: true, features: tier === "pro" ? ["bulk_export"] : [] });
    } }, false, labs);
}

async function results(name: string, params: Record<string, string>, tier = "plus") {
  const res = await report(name, params, tier);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Cache-Control")!, /no-store/);
  return (await res.json()).panels;
}

test("sports lab reports require explicit enablement and a current paid account", async () => {
  const form = sample("drives");
  assert.equal((await report("drives", form, "plus", false)).status, 404);
  assert.equal((await report("drives", form, "free")).status, 403);
  assert.equal((await report("drives", { ...form, dataset: "{" })).status, 422);
});

test("completed drives use the first ordered snap and preserve period transitions", async () => {
  const form = sample("drives");
  const data = JSON.parse(form.dataset);
  data[0].snaps.reverse();
  form.dataset = JSON.stringify(data);
  const [panel] = await results("drives", { ...form, maxYards: "20", minYards: "20" });
  assert.equal(panel.rows.length, 1);
  assert.equal(panel.rows[0].Period, 1);
  assert.match(panel.sequences[0].plays[0], /Holding/);
  assert.match(panel.sequences[0].plays[1], /P2/);
  const [extra] = await results("drives", { ...form, period: "5" });
  assert.equal(extra.rows[0].Period, 5);
  data[0].complete = false;
  const [subset] = await results("drives", { ...form, offense: "Harbor", dataset: JSON.stringify(data) });
  assert.equal(subset.rows.length, 0);
  data.push(data[0]);
  assert.equal((await report("drives", { ...form, dataset: JSON.stringify(data) })).status, 422);
});

test("tendencies recompute the classified denominator after filters", async () => {
  const form = sample("tendencies");
  const [total, by] = await results("tendencies", form);
  assert.deepEqual(total.rows[0], { Snaps: 12, Classified: 10, Dropbacks: 6, Runs: 4, Unclassified: 2, "Pass %": 60 });
  assert.equal(by.rows.length, 2);
  const [filtered] = await results("tendencies", { ...form, personnel: "11" });
  assert.equal(filtered.rows[0]["Pass %"], 20);
  assert.equal(filtered.rows[0].Classified, 5);
  const [empty] = await results("tendencies", { ...form, down: "4" });
  assert.equal(empty.rows[0]["Pass %"], null);
  const [unknown] = await results("tendencies", { ...form, dataset: JSON.stringify(JSON.parse(form.dataset).slice(-2)) });
  assert.equal(unknown.rows[0]["Pass %"], null);
  assert.equal(unknown.rows[0].Unclassified, 2);
});
