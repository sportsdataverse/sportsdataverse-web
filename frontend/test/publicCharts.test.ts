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
    const png = sharp(Buffer.from(await response.arrayBuffer()));
    const image = await png.metadata();
    assert.deepEqual([image.width, image.height], [480, 290]);
    // Identical placeholder boxes can pass a dimensions check. Compare
    // same-length values and team labels from fixed regions of the PNG.
    const labels = new Set<string>();
    const numbers = new Set<string>();
    for (const [i, [team, value]] of chart.rows.entries()) {
      const crop = async (left: number, width: number) => png.clone()
        .extract({ left, top: 75 + i * 34, width, height: 24 }).greyscale().raw().toBuffer();
      const name = await crop(16, 60);
      const score = await crop(390, 80);
      assert.ok(name.some(v => v < 128) && score.some(v => v < 128), team);
      labels.add(name.toString("base64"));
      numbers.add(score.toString("base64"));
      const low = Math.floor(chart.rows.at(-1)![1] / 100) * 100;
      const high = Math.ceil(chart.rows[0][1] / 100) * 100;
      const x = Math.round(90 + 282 * (value - low) / (high - low));
      const marker = await crop(x - 1, 3);
      assert.ok(marker.some(v => v < 160), `Missing square for ${team}`);
    }
    assert.equal(labels.size, chart.rows.length);
    assert.equal(numbers.size, new Set(chart.rows.map(([, n]) => n)).size);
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
