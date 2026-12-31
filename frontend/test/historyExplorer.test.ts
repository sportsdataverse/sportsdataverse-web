import assert from "node:assert/strict";
import test from "node:test";
import { historyRoots, previewHistory, sampleVariables } from "../lib/historyExplorer.ts";
import { operation } from "../lib/graphqlExamples.ts";
import { graphAccess } from "../lib/graphqlWorkbench.ts";
import { scalePreview } from "../lib/planCatalog.ts";

test("only approved historical roots produce a fragment and no request is executable by the workspace proxy", () => {
  assert.deepEqual(historyRoots, ["playerSeasons", "teamSeasons"]);
  for (const root of historyRoots) {
    const preview = previewHistory(root, sampleVariables);
    assert.ok("request" in preview);
    const body = JSON.parse(preview.request);
    assert.deepEqual(Object.keys(body), ["query", "variables"]);
    assert.deepEqual(body.variables, { season: 2025, first: 1, count: false });
    assert.equal(operation({ kind: root, ...body }), null);
    assert.match(body.query, /filter: \{season: \{eq: \$season\}\}/);
    assert.match(body.query, /nodes \{ \.\.\.SeasonFields \}/);
    assert.ok(body.query.includes(root === "teamSeasons" ? "season teamName games" : "season playerName games"));
    assert.doesNotMatch(preview.request, /auth|sdv_|subscription|liveGame/i);
  }
  for (const root of ["liveGame", "subscription", "playerSeasons: liveGame", "__schema", ""]) {
    assert.ok("issue" in previewHistory(root, sampleVariables));
  }
});

test("an unbounded season, ill-typed variables or extra input suppress every preview output", () => {
  const original = JSON.parse(sampleVariables);
  const invalid = [{ season: null }, { season: "2024" }, { season: undefined }, { season: 2026 },
    { season: 2020.5 }, { season: 1919 }, { count: 0 }, { count: undefined }, { first: "1" }, { first: 101 },
    { first: 0 }, { first: 1.5 }, { liveGame: true }, { authorization: "sensitive" }];
  for (const text of ["", "[", "[]", "null", " ".repeat(512) + sampleVariables,
    ...invalid.map(patch => JSON.stringify({ ...original, ...patch }))]) {
    const failure = previewHistory("teamSeasons", text);
    assert.deepEqual(Object.keys(failure), ["issue"]);
    assert.doesNotMatch(JSON.stringify(failure), /sensitive/);
  }
});

test("fixture retains a partial null and error path while omitted totalCount stays absent", () => {
  for (const first of [1, 2, 100]) for (const count of [false, true]) {
    const preview = previewHistory("teamSeasons", JSON.stringify({ season: 1920, first, count }));
    assert.ok("response" in preview);
    const page = preview.response.data.teamSeasons;
    assert.equal(page.nodes.length, Math.min(first, 2));
    assert.deepEqual(page.nodes[0], { season: 1920, teamName: "Sample team", games: null });
    assert.deepEqual(preview.response.errors[0].path, ["teamSeasons", "nodes", 0, "games"]);
    assert.equal(page.pageInfo.hasNextPage, first === 1);
    assert.equal(page.pageInfo.endCursor, first === 1 ? "sample-page-2" : null);
    assert.equal(Object.hasOwn(page, "totalCount"), count);
    if (count) assert.equal(page.totalCount, 2);
  }
});

test("the preview needs both a test environment and historical GraphQL entitlement", () => {
  for (const tier of ["free", "academic", "plus", "pro", "scale", "team", "commercial"]) {
    for (const features of [[], ["graphql"]]) {
      const access = graphAccess({ owner: "sample", metered: true, tier, features }, "sample");
      const eligible = ["scale", "team", "commercial"].includes(tier) && features.length === 1;
      assert.equal(!!access, eligible);
      assert.equal(!!access && scalePreview({ SDV_SCALE_TEST: "1", VERCEL_ENV: "production" }), false);
      assert.equal(!!access && scalePreview({ SDV_SCALE_TEST: "1", VERCEL_ENV: "preview" }), eligible);
    }
  }
});
