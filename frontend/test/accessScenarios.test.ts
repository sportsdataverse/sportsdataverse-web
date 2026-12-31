import test from "node:test";
import assert from "node:assert/strict";
import { actions, personas, decision } from "../lib/accessScenarios.ts";
import { modeledPlans } from "../lib/accessPreview.ts";
import { matrix, open } from "../scripts/access-matrix.ts";
import { liveCap } from "../lib/liveAccess.ts";

test("independent expected access covers every persona and action including denials", () => {
  const rows = matrix();
  assert.equal(rows.length, 13 * 15);
  assert.equal(new Set(rows.map(r => r.persona + "/" + r.action)).size, rows.length);
  assert.deepEqual(rows.filter(r => r.expected !== r.allowed || !r.reason), []);
  assert.equal(decision("owner", "unknown", open).allowed, false);
  assert.equal(decision("unknown", "manage", open).allowed, false);
});

test("Scale supports historical GraphQL, while live streaming starts at the Live plan", () => {
  const scale = modeledPlans.find(t => t.name === "scale")!;
  assert.deepEqual([scale.priceUsd, scale.monthlyCalls, scale.perMinute, scale.maxRows], [30, 300000, 450, 15000]);
  assert.equal(modeledPlans.find(t => t.name === "team")!.priceUsd, 50);
  assert.equal(decision("scale", "graphql", open).allowed, true);
  for (const tier of ["free", "academic", "plus", "pro", "scale", "team", "commercial"]) {
    const account = { owner: "test", tier, metered: true, features: ["live", "live_feed", "graphql"] };
    for (const action of ["live", "feed", "subscription"]) {
      assert.equal(decision(tier, action, open).allowed, liveCap(account, "test") > 0);
    }
  }
});

test("downgrades and seat revocation immediately recompute the model", () => {
  for (const [before, after, action] of [["team", "scale", "feed"], ["scale", "pro", "graphql"],
    ["pro", "plus", "export"], ["academic", "academic-pending", "academic"],
    ["owner", "seat", "manage"], ["seat", "revoked", "organization"]]) {
    assert.equal(decision(before, action, open).allowed, true);
    assert.equal(decision(after, action, open).allowed, false);
  }
});

test("page visibility, rollout flags and data rights stay separate", () => {
  for (const visitor of personas) for (const action of actions) {
    assert.equal(decision(visitor.id, action.id, { ...open, workspace: false }).allowed, false);
    if (action.category !== "Pages") {
      assert.equal(decision(visitor.id, action.id, { ...open, catalog: false }).allowed, false);
    }
  }
  assert.equal(decision("free", "portal-page", open).allowed, true);
  assert.equal(decision("free", "transfer_portal", open).allowed, false);
  assert.match(decision("scale", "graphql", { ...open, queries: false }).reason, /workbench/);
  assert.match(decision("team", "subscription", { ...open, live: false }).reason, /subscriptions/);
  assert.match(decision("team", "feed", { ...open, feed: false }).reason, /replay/);
});
