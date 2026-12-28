import { test } from "node:test";
import assert from "node:assert/strict";
import { firstQuery, projectCheck } from "../lib/firstProject.ts";
import { tutorialSample } from "../lib/publicTutorial.ts";
import { querySchema, queryString } from "../lib/workspaceQuery.ts";
test("reopening an archived preview preserves filters, count and client request", () => {
  for (const n of [1, 2, 3]) {
    const saved = querySchema.parse(JSON.parse(JSON.stringify(firstQuery(n))));
    const result = projectCheck(saved, tutorialSample.slice(0, n))!;
    assert.deepEqual(result.differences, []);
    assert.ok(result.python.includes(queryString(saved)));
    assert.ok(result.python.includes("SDV_API_KEY"));
  }
});
test("only the exact tutorial query can render generated code", () => {
  const q = firstQuery(1);
  assert.equal(projectCheck({ ...q, value: "secret" }, []), null);
  assert.equal(projectCheck({ ...q, table: "other" }, []), null);
  assert.equal(projectCheck({ ...q, descending: false }, []), null);
  assert.throws(() => firstQuery(4));
});
test("compare changed score and missing games without inferring a cause", () => {
  assert.deepEqual(
    projectCheck(firstQuery(1), [{ ...tutorialSample[0], home_score: 80 }])
      ?.differences,
    [{ Row: 1, Field: "home_score", Archived: 81, Current: 80 }],
  );
  assert.equal(projectCheck(firstQuery(2), [])?.differences.length, 10);
});
