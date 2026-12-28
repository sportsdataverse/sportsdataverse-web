import test from "node:test";
import assert from "node:assert/strict";
import {
  catalog,
  datasets,
  planCatalog,
  scalePreview,
  verifiedCatalog,
} from "../lib/planCatalog.ts";
import {
  blocker,
  ownerDataset,
  preview,
  queryService,
  serviceHolds,
} from "../lib/planFit.ts";
import { TIERS } from "../lib/tiers.ts";

const rows = Object.values(TIERS).map((t) => ({
  tier: t.name,
  label: t.label,
  quota: t.monthlyCalls,
  rate_per_min: t.perMinute,
  max_rows: t.maxRows,
  max_keys: 1,
  price_usd_month: t.priceFrom ? null : t.priceUsd,
  price_from_usd_month: t.priceFrom ? t.priceUsd : null,
  max_streams: t.live ? 4 : 0,
  features: [
    "historical",
    ...(t.paidTables
      ? ["game_reports", "transfer_portal", "player_projections"]
      : []),
    ...(t.bulkExport ? ["bulk_export"] : []),
    ...(t.live ? ["graphql", "live", "live_feed"] : []),
  ],
}));
const scale = {
  ...rows[3],
  tier: "scale",
  label: "Scale",
  price_usd_month: 30,
  quota: 300000,
  max_rows: 15000,
  rate_per_min: 450,
  features: [...rows[3].features, "graphql"],
};
test("catalog keeps offers ordered and hidden plans out of production", () => {
  assert.deepEqual(
    catalog([...rows, scale, { tier: "internal" }]).map((t) => [
      t.label,
      t.priceUsd,
      t.projections,
      t.graphql,
      t.live,
    ]),
    [
      ["Free", 0, false, false, false],
      ["Academic", 0, false, false, false],
      ["Hobby", 5, true, false, false],
      ["Developer", 15, true, false, false],
      ["Live", 50, true, true, true],
      ["Enterprise", 250, true, true, true],
    ],
  );
  assert.equal(
    catalog([{ ...rows[0], quota: 900 }, ...rows.slice(1)])[0].monthlyCalls,
    900,
  );
  assert.deepEqual(catalog([]), catalog(null));
});
test("Scale needs a test environment and a matching API offer", () => {
  assert.equal(
    scalePreview({ SDV_SCALE_TEST: "1", VERCEL_ENV: "production" }),
    false,
  );
  assert.equal(
    scalePreview({ SDV_SCALE_TEST: "1", VERCEL_ENV: "preview" }),
    true,
  );
  assert.equal(catalog(rows, true).length, 6);
  assert.equal(
    catalog(
      [...rows, { ...scale, features: [...scale.features, "live"] }],
      true,
    ).length,
    6,
  );
  const plans = catalog([...rows, scale], true);
  assert.equal(plans.find((t) => t.graphql)?.name, "scale");
  assert.equal(plans.find((t) => t.live)?.name, "team");
  assert.equal(plans[4].priceUsd, 30);
  assert.equal(
    catalog([...rows, { ...scale, max_streams: 4 }], true).length,
    6,
  );
  assert.equal(catalog([...rows, scale, scale], true).length, 6);
});

const ready = {
  catalog: true,
  workspace: true,
  feed: true,
  queries: true,
  live: true,
};

test("staff holds route unavailable services without reporting normal tier exclusions", () => {
  const offers = catalog(
    rows.map((row) => ({ ...row, available_datasets: datasets })),
  );
  assert.deepEqual(serviceHolds(offers, ready), []);
  const holds = serviceHolds(catalog(rows), { ...ready, feed: false });
  assert.deepEqual(
    holds.map((h) => h.team),
    ["Data engineering", "Data engineering", "Data engineering", "Live data"],
  );
  assert.deepEqual(holds.at(-1)?.plans, ["Live", "Enterprise"]);
  assert.ok(
    serviceHolds(offers, { ...ready, catalog: false }).every(
      (h) => h.team === "Data API",
    ),
  );
});
test("every tier limits availability to listed features, current permissions and readable datasets", () => {
  const plans = catalog(
    [...rows, scale].map((row) => ({ ...row, available_datasets: datasets })),
    true,
  );
  assert.equal(plans.length, 7);
  for (const plan of plans) {
    for (const d of datasets) {
      const paid = !["free", "academic"].includes(plan.name);
      assert.equal(ownerDataset(plan, d, ready, [d]), paid, plan.name);
      assert.equal(ownerDataset(plan, d, ready, []), false);
      assert.equal(
        ownerDataset(plan, d, { ...ready, workspace: false }, [d]),
        false,
      );
      assert.equal(
        ownerDataset(plan, d, { ...ready, catalog: false }, [d]),
        false,
      );
      assert.equal(!blocker(plan, d, ready), paid);
    }
    assert.equal(
      !blocker(plan, "graphql", ready),
      ["scale", "team", "commercial"].includes(plan.name),
    );
    assert.equal(
      !blocker(plan, "live", ready),
      ["team", "commercial"].includes(plan.name),
    );
  }
  const partial = catalog(
    rows.map((row) => ({ ...row, available_datasets: ["transfer_portal"] })),
  )[2];
  assert.equal(blocker(partial, "transfer_portal", ready), null);
  assert.equal(blocker(partial, "game_reports", ready), "Dataset unavailable");
  assert.match(
    preview(partial, queryService("projected_box"), 1, ready),
    /Pause/,
  );
  assert.match(
    preview(plans[0], queryService("portal_entries"), 1, ready),
    /Outside plan/,
  );
  assert.equal(queryService("game_report_shots"), "game_reports");
  assert.equal(queryService("preseason_outlook"), "player_projections");
  assert.equal(queryService("schedule"), "history");
});

test("untrusted features, duplicate tiers and stale catalog copies fail closed", () => {
  for (const bad of [
    [...rows, rows[1]],
    [{ ...rows[0], features: [] }, ...rows.slice(1)],
    null,
  ]) {
    assert.equal(verifiedCatalog(structuredClone(catalog(bad))), false);
  }
  const free = catalog([
    { ...rows[0], features: rows[4].features, available_datasets: datasets },
    ...rows.slice(1),
  ])[0];
  assert.ok(blocker(free, "transfer_portal", ready));
  assert.ok(blocker(free, "export", ready));
  assert.ok(blocker(free, "graphql", ready));
  for (const available_datasets of [
    undefined,
    null,
    ["transfer_portal", 0],
    "transfer_portal",
  ]) {
    const plan = catalog(
      rows.map((row) => ({ ...row, available_datasets })),
    )[2];
    assert.equal(
      blocker(plan, "transfer_portal", ready),
      "Dataset unavailable",
    );
  }
});

test("the server requests uncached availability each time and drops revoked sources", async (t) => {
  const calls: string[] = [];
  let available = ["transfer_portal"];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    calls.push(url.pathname + url.search + " " + options.cache);
    return Response.json(
      rows.map((row) => ({ ...row, available_datasets: available })),
    );
  });
  assert.equal(
    blocker((await planCatalog())[2], "transfer_portal", ready),
    null,
  );
  available = [];
  assert.equal(
    blocker((await planCatalog())[2], "transfer_portal", ready),
    "Dataset unavailable",
  );
  assert.deepEqual(
    calls,
    Array(2).fill("/v1/plans?availability=true no-store"),
  );
});
