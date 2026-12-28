import { test } from "node:test";
import assert from "node:assert/strict";
import { forecast, blocker, preview, constraints } from "../lib/planFit.ts";
import {
  catalog,
  verifiedCatalog,
  type DisplayPlan,
} from "../lib/planCatalog.ts";
const plans = catalog(null);
const live = plans.find((t) => t.name === "team")!,
  dev = plans.find((t) => t.name === "pro")!;
const scale: DisplayPlan = {
  ...dev,
  name: "scale",
  graphql: true,
  monthlyCalls: 300000,
  perMinute: 450,
  maxRows: 15000,
};
const ready = {
  catalog: true,
  workspace: true,
  feed: true,
  queries: true,
  live: true,
};
test("A short burst can fail despite being below quota", () => {
  const load = forecast({
    days: 1,
    minutes: 1,
    refreshes: 1,
    pages: 2,
    games: 226,
  })!;
  assert.deepEqual(load, { peak: 452, month: 452 });
  assert.equal(
    constraints(scale, "graphql", load, ready),
    "Minute limit exceeded",
  );
  assert.equal(constraints(live, "graphql", load, ready), "Fits listed limits");
  assert.match(constraints(scale, "live", load, ready), /Outside plan/);
});
test("Overflows, fractional games and impossible months are rejected", () => {
  for (const days of [1.1, 32, -1, NaN, Infinity, 0])
    assert.equal(
      forecast({ days, minutes: 1, refreshes: 1, pages: 1, games: 1 }),
      null,
    );
  assert.equal(
    forecast({
      days: 31,
      minutes: 1440,
      refreshes: 11111111,
      pages: 33,
      games: 99999,
    }),
    null,
  );
});
test("A stale catalog and missing releases cannot confirm availability", () => {
  assert.equal(verifiedCatalog(plans), false);
  for (const t of plans)
    assert.ok(blocker(t, "history", { ...ready, catalog: false }));
  assert.equal(blocker(live, "feed", { ...ready, feed: false }), "Replay only");
  assert.ok(blocker(live, "subscription", { ...ready, live: false }));
  assert.ok(blocker(scale, "graphql", { ...ready, queries: false }));
  assert.ok(blocker({ ...scale, live: true, streams: 3 }, "live", ready));
});
test("Live to Scale retains only historical GraphQL, Developer loses it too", () => {
  assert.match(preview(scale, "graphql", 1, ready), /Continue/);
  assert.match(preview(dev, "graphql", 1, ready), /Pause/);
  for (const kind of ["feed", "live", "subscription"] as const)
    assert.match(preview(scale, kind, 1, ready), /Pause/);
  assert.match(preview(scale, "history", 15001, ready), /Edit/);
  assert.match(preview(scale, "history", 15000, ready), /Continue/);
});
