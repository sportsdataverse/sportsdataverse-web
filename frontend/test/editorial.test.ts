import assert from "node:assert/strict";
import test from "node:test";
import { catalog } from "../lib/history/catalog.ts";
import { historyPost } from "../lib/history/index.ts";
import type { Panel } from "../lib/history/read.ts";

function sample(name: string) {
  return Object.fromEntries(
    Object.entries(catalog[name].fields).map(([k, v]) => [k, v.initial ?? ""]),
  );
}
function run(
  name: string,
  params: Record<string, string>,
  tier = "pro",
  labs = true,
) {
  return historyPost(
    new Request("https://example.org", {
      method: "POST",
      body: JSON.stringify({ name, params }),
    }),
    {
      enabled: true,
      owner: async () => "gh:7",
      send: async (call) => {
        assert.equal(call.path, "/v1/me/usage");
        return Response.json({ owner: call.owner, metered: true, tier });
      },
    },
    false,
    labs,
  );
}
async function report(
  name: string,
  params = sample(name),
  tier = "pro",
): Promise<Panel> {
  const res = await run(name, params, tier);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control")!, /no-store/);
  return (await res.json()).panels[0];
}

test("briefing cites dated records and preserves historical results independently of a projection", async () => {
  const params = sample("gameNotes");
  const p = await report("gameNotes");
  assert.equal(p.rows[0].Finding, "2–1–0");
  assert.equal(p.plot?.points.length, 3);
  assert.equal(p.rows.length, p.gameRecords!.length);
  for (const [i, r] of p.gameRecords!.entries()) {
    assert.equal(p.rows[i].Evidence, r.id);
    const e = JSON.parse(r.source);
    assert.ok(e.query && e.from <= e.through && e.through === params.cutoff);
    assert.ok(
      e.records.every(
        (g: { source: string }) => g.source === "Demo box scores",
      ),
    );
    if (e.projection) assert.equal(p.rows[i].Topic, "Model projection");
  }
  assert.match(String(p.rows.at(-1)!.Finding), /57%/);
  const input = JSON.parse(params.dataset);
  input.games.reverse();
  input.games.push({
    ...input.games[0],
    revision: 2,
    available: "2025-02-06",
    score: [0, 90],
  });
  assert.deepEqual(
    await report("gameNotes", { ...params, dataset: JSON.stringify(input) }),
    p,
  );
});
test("game notes suppress future records and forecasts and gate access", async () => {
  const params = sample("gameNotes");
  assert.equal((await run("gameNotes", params, "plus")).status, 403);
  assert.equal((await run("gameNotes", params, "pro", false)).status, 404);
  const p = await report("gameNotes", { ...params, cutoff: "2025-02-01" });
  assert.equal(p.rows[0].Finding, "1–0–0");
  assert.doesNotMatch(JSON.stringify(p), /G[2-5]|Demo v1/);
  assert.equal(p.rows.at(-1)!.Finding, "Unavailable");
  assert.equal(
    (await run("gameNotes", { ...params, opponent: params.team })).status,
    422,
  );
});
