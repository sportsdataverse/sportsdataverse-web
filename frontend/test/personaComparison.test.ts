import test from "node:test";
import assert from "node:assert/strict";
import { comparePersonas, destinations, readPair, scenarioLink } from "../lib/personaComparison.ts";
import { personas } from "../lib/accessScenarios.ts";

const ready = { workspace: true, catalog: true, queries: true, live: true, feed: true };
const pair = { left: "free", right: "pro", route: "/workspace" };

test("differences only preserves page, preview, CSV and bulk totals", () => {
  const full = comparePersonas(pair, ready, false);
  const diff = comparePersonas(pair, ready, true);
  assert.deepEqual(diff.categories, full.categories);
  assert.deepEqual(full.rows.map(r => r.action.id), ["page", "preview", "csv", "export"]);
  assert.deepEqual(diff.rows.map(r => r.action.id), ["export"]);
  assert.deepEqual(diff.rows[0].results.map(r => r.allowed), [false, true]);
});

test("flag holds are separate from academic, login, seat and historical data requirements", () => {
  const compare = (left: string, right: string, route: string) =>
    comparePersonas({ left, right, route }, { ...ready, queries: false }, false).rows;
  for (const [a, b, route, feature] of [
    ["guest", "free", "/workspace", "page"], ["academic-pending", "academic", "/account", "academic"],
    ["revoked", "seat", "/account", "organization"], ["seat", "owner", "/account", "manage"],
    ["scale", "team", "/workspace/graphql", "subscription"],
  ]) assert.deepEqual(compare(a, b, route).find(r => r.action.id === feature)!.results.map(r => r.allowed), [false, true]);
  const query = compare("scale", "team", "/workspace/graphql").find(r => r.action.id === "graphql")!;
  assert.ok(query.results.every(r => r.allowed && r.hold?.includes("workbench")));
});

test("scenario links round trip only listed fixture labels and destinations", () => {
  for (const left of personas) for (const route of destinations) {
    const state = { ...pair, left: left.id, route };
    const url = new URL(scenarioLink(state));
    assert.deepEqual([...url.searchParams.keys()], ["left", "right", "route"]);
    assert.deepEqual(readPair(Object.fromEntries(url.searchParams)), state);
  }
  const reset = readPair({ left: ["owner"], right: "unknown", route: "//other", token: "private" });
  assert.deepEqual(reset, { left: "guest", right: "free", route: "/workspace" });
  assert.throws(() => scenarioLink({ ...pair, route: "unlisted" }));
});
