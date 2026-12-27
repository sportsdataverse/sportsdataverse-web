import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { axes, chartPoints, chartSchema, chartSvg } from "../lib/chartStudio.ts";
import { chartPost } from "../lib/chartExport.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";
import type { WorkspaceDeps } from "../lib/workspace.ts";

const rows = [
  { season: 2023, week: 2, rushing: 0 },
  { season: 2023, week: 1, rushing: 13 },
  { season: 2024, week: 2, rushing: "4" },
  { season: 2024, week: 1, rushing: 18 },
  { season: 2024, week: null, rushing: 25 },
];
const chart = chartSchema.parse({
  query: { ...initialQuery("nfl", "weekly"), column: "team", value: "A&B" },
  mode: "trend", x: "week", y: "rushing", xUnit: "games", yUnit: "yd",
  points: chartPoints(rows, "week", "rushing", true),
});

test("the basic chart works without paid access, rejects missing coordinates and keeps zero", () => {
  assert.deepEqual(axes([]), []);
  assert.deepEqual(axes([{ a: null, b: "0", c: "text", d: false }]), ["b"]);
  const points = chartPoints(rows, "week", "rushing", false);
  assert.equal(points.length, 4);
  assert.equal(chartSchema.safeParse({ ...chart, points }).success, false);
  assert.deepEqual(points[0], { x: 2, y: 0, season: null });
  const svg = chartSvg({ ...chart, mode: "scatter", points });
  assert.equal((svg.match(/stroke="#ffffff"/g) ?? []).length, 4);
  assert.doesNotMatch(svg, /polyline|NaN|Infinity/);
});

test("season overlays keep labels, units and filters with separate trend lines", () => {
  const svg = chartSvg(chart);
  assert.equal((svg.match(/polyline/g) ?? []).length, 2);
  for (const label of ["week (games)", "rushing (yd)", "2023", "2024", "team eq A&amp;B", "nfl.weekly"]) assert.ok(svg.includes(label));
  assert.doesNotMatch(chartSvg({ ...chart, yUnit: "<script>" }), /<script>/);
  assert.ok(!chartSchema.safeParse({ ...chart, points: [2000,2001,2002,2003].map(season => ({ season, x: 1, y: 1 })) }).success);
});

function request(format: string) {
  return new Request("https://example.org", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ format, chart, owner: "spoof" }),
  });
}
function account(tier: string, owner = "customer"): WorkspaceDeps {
  return { enabled: true, owner: async () => "customer", send: async call => {
    assert.deepEqual(call, { owner: "customer", method: "GET", path: "/v1/me/usage" });
    return Response.json({ owner, tier, metered: true });
  }};
}

test("exports are private, recheck authorization and encode the same chart at 1800px", async () => {
  for (const deps of [account("free"), account("academic"), account("plus", "other")]) {
    assert.equal((await chartPost(request("svg"), deps)).status, 403);
  }
  assert.equal((await chartPost(request("pdf"), account("plus"))).status, 400);
  const svg = await chartPost(request("svg"), account("plus"));
  assert.match(svg.headers.get("cache-control")!, /no-store/);
  assert.equal(await svg.text(), chartSvg(chart));
  const png = await chartPost(request("png"), account("scale"));
  assert.equal(png.headers.get("content-type"), "image/png");
  const data = Buffer.from(await png.arrayBuffer());
  assert.equal((await sharp(data).metadata()).width, 1800);
  assert.deepEqual(data, await sharp(Buffer.from(chartSvg(chart))).png().toBuffer());
});
