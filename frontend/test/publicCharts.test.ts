import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { publicCharts } from "../lib/publicCharts.ts";
import { publicChartGet } from "../lib/renderEmbed.ts";

test("anonymous attributed embeds have a bounded image, accessible fallback and source link", async () => {
  for (const chart of publicCharts) {
    const response = await publicChartGet(new Request("https://example.org" + chart.path), chart.id);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.equal(response.headers.get("set-cookie"), null);
    const image = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.deepEqual([image.width, image.height], [480, 290]);
    assert.ok(chart.snippet.includes(chart.alt) && chart.snippet.includes("/data/embeds#" + chart.id));
    assert.match(chart.snippet, /SportsDataverse/);
    assert.equal(chart.rows.length, 5);
    assert.ok(chart.source.url.startsWith("https://github.com/sportsdataverse/sportsdataverse-data/"));
  }
  assert.match(publicCharts[1].alt, /HOU 3974/);
});

test("premium and saved-query inputs are rejected", async () => {
  const url = "https://example.org/";
  for (const id of ["premium", "saved-query-id", "__proto__"]) {
    assert.equal((await publicChartGet(new Request(url), id)).status, 404);
  }
  assert.equal((await publicChartGet(new Request(url + "?query=private"), publicCharts[0].id)).status, 404);
});
