import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import sharp from "sharp";
import {
  renderPublication,
  publicationPost,
} from "../lib/publicationExport.ts";
const base = {
  dataset: "nba-rebounds-2025-v1",
  view: "chart",
  font: "sans-serif",
  color: "#135fa3",
  width: 900,
  height: 560,
  dpi: 150,
  format: "svg",
} as const;
test("same approved labels, marks and pixels across formats", async () => {
  for (const view of ["chart", "table"] as const) {
    const spec = { ...base, view };
    const svg = await renderPublication(spec);
    assert.match(svg.toString(), /3974/);
    assert.match(svg.toString(), /CC BY/);
    assert.match(svg.toString(), /#135fa3/);
    const png = await renderPublication({ ...spec, format: "png" });
    const pdf = await renderPublication({ ...spec, format: "pdf" });
    const meta = await sharp(png).metadata();
    assert.deepEqual([meta.width, meta.height, meta.density], [900, 560, 150]);
    const start = pdf.indexOf("stream\n") + 7;
    const rgb = inflateSync(
      pdf.subarray(start, pdf.indexOf("\nendstream", start)),
    );
    assert.equal(
      rgb.equals(await sharp(png).removeAlpha().raw().toBuffer()),
      true,
    );
    assert.match(
      pdf.toString("latin1"),
      /\/MediaBox \[0 0 432.0000 268.8000\]/,
    );
  }
});
test("no arbitrary SVG, unsupported fonts or denied releases", async () => {
  for (const format of ["png", "pdf", "svg"]) {
    for (const patch of [
      { dataset: "private" },
      { font: "url(x)" },
      { svg: "<script/>" },
      {},
    ]) {
      const req = new Request("https://sdv.test", {
        method: "POST",
        headers: {
          "sec-fetch-site": "same-origin",
          "content-type": "application/json",
        },
        body: JSON.stringify({ ...base, format, ...patch }),
      });
      const response = await publicationPost(req, {
        enabled: true,
        owner: async () => "a",
        send: async () =>
          Response.json({
            owner: "a",
            tier: Object.keys(patch).length ? "pro" : "plus",
            metered: true,
            used: 0,
            quota: 20,
          }),
      });
      assert.ok([400, 403].includes(response.status));
    }
  }
});
