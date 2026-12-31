import test from "node:test";
import assert from "node:assert/strict";
import { estimateHistorical, expectedAccess, sampleCursor, samplePage } from "../lib/queryLimits.ts";
import { graphAccess } from "../lib/graphqlWorkbench.ts";

const read = { root: "teamSeasons", season: 2025, first: 1, count: false } as const;

test("count adds a thousand possible rows and changes monthly units", () => {
  assert.deepEqual(estimateHistorical(read), { rows: 1, units: 1, requests: 300000 });
  assert.deepEqual(estimateHistorical({ ...read, first: 100, count: true }),
    { rows: 1100, units: 2, requests: 150000 });
});

test("partial pages preserve usable fields, map REST names and stop at the fixture boundary", () => {
  for (const root of ["teamSeasons", "playerSeasons"] as const) {
    const input = { ...read, root };
    const page = samplePage(input, null);
    assert.equal(page.cursor, sampleCursor);
    assert.equal(page.node.games, null);
    assert.deepEqual(page.errors[0].path, [root, "nodes", 0, "games"]);
    const next = samplePage(input, page.cursor);
    assert.deepEqual(next.errors, []);
    assert.equal(next.cursor, null);
    assert.equal(next.node.games, 8);
    assert.deepEqual(Object.values(next.rest), Object.values(next.node));
    assert.equal(samplePage({ ...input, first: 2 }, null).cursor, null);
    assert.throws(() => samplePage(input, "unexpected"));
  }
});

test("expected plan outcomes agree with verified entitlements even with surplus feature labels", () => {
  for (const [i, tier] of ["pro", "scale", "team"].entries()) {
    const payload = { tier, owner: "sample", metered: true, features: ["graphql", "live", "live_feed"] };
    const approved = graphAccess(payload, "sample");
    assert.equal(!!approved, expectedAccess[i].historical);
    assert.equal(!!approved?.cap, expectedAccess[i].live);
    assert.equal(graphAccess(payload, "other"), null);
  }
});
