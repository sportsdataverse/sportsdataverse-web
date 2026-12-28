import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { socialPost } from "../lib/socialExport.ts";
import { graphic } from "../lib/socialGraphic.ts";
const draft = {
  headline: "W".repeat(96),
  dataset: "nba-rebounds-2025-v1",
  shape: "square",
  accent: "#992244",
} as const;
function run(input: unknown, tier = "plus") {
  return socialPost(
    new Request("https://site.test/api/account/social", {
      method: "POST",
      headers: {
        "sec-fetch-site": "same-origin",
        "content-type": "application/json",
      },
      body: JSON.stringify(input),
    }),
    {
      enabled: true,
      owner: async () => "one",
      send: async () => Response.json({ tier, owner: "one", metered: true }),
    },
  );
}
test("approved statistics, credit and long headline fit both canvases", async () => {
  for (const shape of ["square", "portrait"] as const) {
    const input = { ...draft, shape };
    const { svg, height } = graphic(input);
    assert.match(svg, /CC BY 4.0/);
    assert.match(svg, /3974/);
    assert.equal(svg.match(/textLength="916"/g)?.length, 3);
    const response = await run(input);
    assert.equal(response.status, 200);
    const meta = await sharp(
      Buffer.from(await response.arrayBuffer()),
    ).metadata();
    assert.deepEqual([meta.width, meta.height], [1080, height]);
  }
});
test("no arbitrary sources or markup", async () => {
  for (const fields of [
    { dataset: "restricted" },
    { headline: "<script>" },
    { svg: "custom" },
  ])
    assert.equal((await run({ ...draft, ...fields })).status, 400);
  assert.equal((await run(draft, "free")).status, 403);
});
