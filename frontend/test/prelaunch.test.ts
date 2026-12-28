import { test } from "node:test";
import assert from "node:assert/strict";
import { prelaunch } from "../lib/prelaunch.ts";
import { TIERS } from "../lib/tiers.ts";

function rows() {
  return Object.values(TIERS).map((t) => ({
    tier: t.name,
    label: t.label,
    quota: t.monthlyCalls,
    max_keys: t.keys,
    rate_per_min: t.perMinute,
    max_rows: t.maxRows,
    price_usd_month: t.priceFrom ? null : t.priceUsd,
    price_from_usd_month: t.priceFrom ? t.priceUsd : null,
    features: [
      "historical",
      ...(t.live ? ["live", "live_feed", "graphql"] : []),
    ],
    max_streams: t.live ? (t.name === "team" ? 4 : 16) : 0,
    available_datasets: [] as string[],
  }));
}

function fixture(plans: unknown, closed = true): typeof fetch {
  return async (url, init) => {
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.headers, undefined);
    assert.equal(init?.method, undefined);
    assert.equal(init?.redirect, "error");
    const path = new URL(String(url)).pathname;
    if (path === "/v1/plans")
      return Response.json(plans, {
        headers: { "Cache-Control": closed ? "no-store" : "public" },
      });
    if (path === "/v1/auth/status")
      return Response.json({ signup_enabled: !closed, preview: false });
    if (path === "/data/tutorial") return new Response("OK");
    if (!closed && path === "/workspace") throw Error("private details");
    return new Response(null, { status: closed ? 404 : 200 });
  };
}

test("anonymous checks accept a closed site with a verified projection", async () => {
  const results = await prelaunch(fixture(rows()));
  assert.equal(results.length, 5);
  assert.deepEqual(
    results.flatMap((r) => r.issues),
    [],
  );
});

test("a failing request cannot hide other holds or disclose its body", async () => {
  const results = await prelaunch(fixture(rows(), false));
  assert.deepEqual(
    results.filter((r) => r.issues.length).map((r) => r.name),
    ["Pricing", "Workspace", "Registration", "Catalog"],
  );
  assert.ok(!JSON.stringify(results).includes("private details"));
});

test("unexpected Scale, stale projection, dataset drift and early live access are holds", async () => {
  const bad = rows();
  bad[0].features.push("live_feed");
  bad[0].available_datasets.push("game_reports");
  const issues = (await prelaunch(fixture(bad))).flatMap((r) => r.issues);
  assert.equal(issues.length, 2);
  for (const data of [
    [...rows(), { tier: "scale" }],
    rows().map((r) => ({ ...r, available_datasets: undefined })),
    null,
  ]) {
    assert.ok((await prelaunch(fixture(data))).some((r) => r.issues.length));
  }
});
