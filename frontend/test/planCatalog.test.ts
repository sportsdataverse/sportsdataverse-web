import test from "node:test";
import assert from "node:assert/strict";
import { catalog, scalePreview } from "../lib/planCatalog.ts";
import { TIERS } from "../lib/tiers.ts";

const rows = Object.values(TIERS).map((t) => ({
  tier: t.name, label: t.label, quota: t.monthlyCalls, rate_per_min: t.perMinute, max_rows: t.maxRows,
  max_keys: 1, price_usd_month: t.priceFrom ? null : t.priceUsd, price_from_usd_month: t.priceFrom ? t.priceUsd : null,
  max_streams: t.live ? 4 : 0, features: [...(t.paidTables ? ["game_reports","transfer_portal","player_projections"] : []),
    ...(t.bulkExport ? ["bulk_export"] : []), ...(t.live ? ["graphql","live","live_feed"] : [])],
}));
const scale = { ...rows[3], tier: "scale", price_usd_month: 30, quota: 300000, max_rows: 15000, rate_per_min: 450, features: [...rows[3].features,"graphql"] };
test("catalog keeps offers ordered and hidden plans out of production", () => {
  assert.deepEqual(catalog([...rows, scale, {tier:"internal"}]).map(t => [t.label, t.priceUsd, t.projections, t.graphql, t.live]), [
    ["Free",0,false,false,false],["Academic",0,false,false,false],["Hobby",5,true,false,false],
    ["Developer",15,true,false,false],["Live",50,true,true,true],["Enterprise",250,true,true,true],
  ]);
  assert.equal(catalog([{...rows[0], quota: 900}, ...rows.slice(1)])[0].monthlyCalls, 900);
  assert.deepEqual(catalog([]), catalog(null));
});
test("Scale needs a test environment and a matching API offer", () => {
  assert.equal(scalePreview({SDV_SCALE_TEST:"1", VERCEL_ENV:"production"}), false);
  assert.equal(scalePreview({SDV_SCALE_TEST:"1", VERCEL_ENV:"preview"}), true);
  assert.equal(catalog(rows, true).length, 6);
  assert.equal(catalog([...rows, {...scale, features: [...scale.features, "live"]}], true).length, 6);
  const plans = catalog([...rows, scale], true);
  assert.equal(plans.find(t => t.graphql)?.name, "scale");
  assert.equal(plans.find(t => t.live)?.name, "team");
  assert.equal(plans[4].priceUsd, 30);
});
