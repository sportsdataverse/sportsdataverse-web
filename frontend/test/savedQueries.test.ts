import test from "node:test";
import assert from "node:assert/strict";
import { projectsPost, type Saved } from "../lib/projects.ts";
import { initialQuery, queryString, type Query } from "../lib/workspaceQuery.ts";
import { defaultFilters, describeQuery, differences, copyRequest, libraryView } from "../lib/savedQueries.ts";

const q = initialQuery("nba", "schedule");
const a: Saved = { project: "Research", name: "Game 10", id: "a".repeat(32), query: q };
const b: Saved = { project: "Archive", name: "Game 2", id: "b".repeat(32), query: { ...q, league: "nfl" } };
const c: Saved = { project: "Research", name: "Game 1", id: "c".repeat(32), query: { ...q, table: "plays" } };
const items = [a, b, c];
const view = (filters = {}) => libraryView(items, { ...defaultFilters, ...filters });
const visible = (filters = {}) => view(filters).results.map(r => r.item);

test("searches names and sources without treating user text as patterns", () => {
  assert.deepEqual(visible({ search: "  SCHEDULE   RESEARCH Game " }), [a]);
  assert.deepEqual(visible({ search: "nba.plays" }), [c]);
  assert.deepEqual(visible({ search: "*" }), []);
  assert.deepEqual(visible({ project: "Research", league: "nba", table: "schedule" }), [a]);
  assert.deepEqual(visible({ project: "Archive", league: "nba" }), []);
  assert.deepEqual(view({ league: "nfl" }).tables, ["schedule"]);
  assert.deepEqual(view().projects, ["Archive", "Research"]);
  assert.deepEqual(view().leagues, ["nba", "nfl"]);
  assert.deepEqual(libraryView([], defaultFilters).results, []);
});

test("all orders are stable, numeric and independent of the original item order", () => {
  assert.deepEqual(visible(), [b, c, a]);
  assert.deepEqual(visible({ sort: "Query name" }), [c, b, a]);
  assert.deepEqual(visible({ sort: "Dataset" }), [c, a, b]);
  const second = { ...a, id: b.id };
  assert.deepEqual(libraryView([second, a], defaultFilters).results.map(r => r.item), [a, second]);
  assert.equal(items[0], a);
});

test("duplicates reflect the full request across projects, including matches outside the view", () => {
  const copy = { ...b, query: { ...q, operator: "lte" as const, descending: true } };
  const result = libraryView([a, copy, c], { ...defaultFilters, project: "Archive", duplicates: true });
  assert.deepEqual(result.results, [{ item: copy, others: 1 }]);
  assert.deepEqual(visible({ duplicates: true }), []);
  assert.deepEqual(differences(a.query, copy.query), []);
});

test("previews preserve operators, case, embedded punctuation and significant whitespace", () => {
  const filter = { ...q, column: "name", value: "  A & B  ", operator: "ne" as const, order: "points", descending: true };
  assert.deepEqual(describeQuery(filter), { Dataset: "nba.schedule", Filter: 'name ≠ "A & B"', Order: "points descending", "Row limit": "25" });
  assert.deepEqual(differences(filter, { ...filter, value: "A & B" }), []);
  assert.deepEqual(differences(q, filter).map(d => d.key), ["Filter", "Order"]);
  const changes: Partial<Query>[] = [
    { limit: 250 }, { order: "" }, { order: "id" }, { descending: false }, { league: "wnba" },
    { table: "scores" }, { column: "team" }, { operator: "eq" }, { value: "a & B" }, { value: "A  & B" },
  ];
  for (const change of changes) {
    const other = { ...filter, ...change };
    assert.notEqual(queryString(filter), queryString(other));
    assert.equal(differences(filter, other).length, 1);
  }
});

test("copies reject full storage, blank or oversized titles and conflicting destinations", () => {
  assert.ok(copyRequest(items, 3, a, "New", a.name).error);
  assert.ok(copyRequest(items, 2, a, "New", a.name).error);
  for (const [project, name] of [["   ", "Q"], ["P", ""], ["P".repeat(61), "Q"], ["P", "Q".repeat(81)],
    [" Research ", "Another"], [" archive", " GAME 2 "]]) {
    assert.ok(copyRequest(items, 4, a, project, name).error);
  }
  assert.ok(copyRequest(items, 4, a, "P".repeat(60), "Q".repeat(80)).body);
});

test("a copy goes through the existing owner's save action with no original id, rows or schedules", async () => {
  const { body } = copyRequest(items, 4, a, " Archive ", " New ");
  const expected = { action: "save", query: q, name: "New", project: "Archive" };
  assert.deepEqual(body, expected);
  const response = await projectsPost(new Request("https://example.test", { method: "POST", body: JSON.stringify(body) }), {
    enabled: true, owner: async () => "gh:owner",
    send: async call => {
      assert.deepEqual(call, { method: "POST", path: "/v1/me/projects", owner: "gh:owner", body: expected });
      return Response.json({ limit: 4, items: [...items, { ...expected, id: "d".repeat(32) }] });
    },
  });
  assert.equal(response.status, 200);
  const saved = await response.json();
  assert.deepEqual(saved.items[0], a);
  assert.equal(saved.items.length, 4);
});

test("server capacity is authoritative if space runs out after the library is loaded", async () => {
  const { body } = copyRequest(items, 4, a, "Archive", "New");
  const response = await projectsPost(new Request("https://example.test", { method: "POST", body: JSON.stringify(body) }), {
    enabled: true, owner: async () => "gh:owner", send: async () => new Response(null, { status: 409 }),
  });
  assert.equal(response.status, 409);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
});
