import assert from "node:assert/strict";
import { test } from "node:test";
import { duplicateKeys, invalidFilterKeys } from "../lib/platform/queryKeys.ts";
import { parseQueryView, queryViewParams } from "../lib/platform/viewState.ts";

test("a shared duplicate remains editable and is rejected under the same wire key at both boundaries", () => {
  const params = new URLSearchParams("schema=cfb&table=team_summaries_weekly&through_week=5&through_week=6");
  const view = parseQueryView(params, ["cfb"]);
  assert.deepEqual(queryViewParams(view).getAll("through_week"), ["5", "6"]);
  assert.deepEqual([...invalidFilterKeys(view.filters)], ["through_week"]);
  assert.deepEqual([...duplicateKeys(params.keys())], ["through_week"]);
});

test("ranges and unfinished filter rows do not collide", () => {
  const params = new URLSearchParams("week__gte=5&week__lte=6&week__gte=");
  const view = parseQueryView(params, ["cfb"]);
  assert.equal(invalidFilterKeys(view.filters).size, 0);
  assert.equal(duplicateKeys(queryViewParams(view).keys()).size, 0);
});

test("control keys cannot overwrite filters during serialization or CSV export", () => {
  for (const column of ["schema", "table", "order", "select", "limit", "format", "offset", "cursor", "grid.q"]) {
    assert.ok(invalidFilterKeys([{ column, op: "", value: "1" }]).has(column));
  }
});

test("scalar pagination survives shared links without turning into filter rows", () => {
  for (const key of ["offset", "cursor"]) {
    const params = new URLSearchParams("schema=cfb&table=team_summaries_weekly&through_week=5");
    params.set(key, "1");
    const view = parseQueryView(params, ["cfb"]);
    assert.equal(invalidFilterKeys(view.filters).size, 0);
    assert.equal(queryViewParams(view).get(key), "1");
  }
});
