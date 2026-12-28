import assert from "node:assert/strict";
import test from "node:test";
import { catalog } from "../lib/history/catalog.ts";
import { historyPost } from "../lib/history/index.ts";
import type { Panel } from "../lib/history/read.ts";
const params = Object.fromEntries(
  Object.entries(catalog.mediaGuide.fields).map(([k, c]) => [k, c.initial!]),
);
const run = (body = JSON.parse(params.dataset), tier = "pro") =>
  historyPost(
    new Request("https://example.test", {
      method: "POST",
      body: JSON.stringify({
        name: "mediaGuide",
        params: { ...params, dataset: JSON.stringify(body) },
      }),
    }),
    {
      enabled: true,
      owner: async () => "one",
      send: async () => Response.json({ owner: "one", tier, metered: true }),
    },
    false,
    true,
  );
test("guide preserves both player IDs and dated clickable evidence", async () => {
  const panels: Panel[] = (await (await run()).json()).panels;
  assert.deepEqual([panels[1].rows[0].ID, panels[3].rows[0].ID], ["P1", "P2"]);
  assert.equal(panels[0].rows[0].Wins, 3);
  assert.equal(panels[4].rows[0].Finding, "2–1–0");
  const index = panels[5];
  assert.equal(index.rows.length, 7);
  for (const [i, item] of index.rows.entries()) {
    const row = index.gameRecords![i];
    assert.equal(row.id, item.ID);
    assert.equal(JSON.parse(row.source).source, item.Source);
  }
});
test("missing coverage, duplicate IDs, later rosters and Hobby access", async () => {
  const empty = await run({ rosters: [], games: [] });
  assert.match(
    (await empty.json()).panels[0].note,
    /Missing roster and schedule/,
  );
  const input = JSON.parse(params.dataset);
  input.rosters[1].players[0].id = "P1";
  assert.equal((await run(input)).status, 422);
  input.rosters.pop();
  input.rosters[0].checked = "2025-02-06";
  assert.equal((await run(input)).status, 422);
  assert.equal((await run(undefined, "plus")).status, 403);
});
