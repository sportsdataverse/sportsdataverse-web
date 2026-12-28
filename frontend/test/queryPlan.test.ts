import assert from "node:assert/strict";
import { test } from "node:test";
import { datasetPath } from "../lib/workspace.ts";
import { evidenceQuery } from "../lib/workspaceEvidence.ts";
import { initialQuery, querySchema } from "../lib/workspaceQuery.ts";
import { isQueryPage, planQuery, recovery } from "../lib/queryPlan.ts";

const q = initialQuery("mbb", "schedule");
const ranked = { ...q, column: "season", value: "2025", order: "game_id", descending: true };

test("planned parameters match the route, including reserved characters and inactive settings", () => {
  const manual = { ...ranked, value: "  A & B#?=5  " };
  const { request } = planQuery(manual, false);
  assert.equal(request, "mbb/schedule?limit=25&season__eq=A+%26+B%23%3F%3D5&order=-game_id");
  assert.equal(datasetPath({ action: "query", ...manual }), "/v1/me/workspace/query/" + request);
  const unused = { ...q, descending: true, operator: "lt" as const };
  assert.equal(planQuery(unused, false).request, "mbb/schedule?limit=25");
});

test("draft issues stay on individual fields, including incomplete filters", () => {
  assert.ok(planQuery({ ...q, value: "2025" }, false).issues.column);
  assert.ok(planQuery({ ...ranked, value: "   " }, false).issues.value);
  const invalid = { ...ranked, order: "x__y", column: "2team", value: "A".repeat(121), limit: 1.5 };
  const { query, issues, request } = planQuery(invalid, false);
  assert.equal(query, null);
  assert.equal(request, null);
  assert.deepEqual(Object.keys(issues).sort(), ["column", "limit", "order", "value"]);
});

test("manual and evidence previews respect their separate limits and season rules", () => {
  for (const limit of [-1, 0, 1, 1.1, 25, 26, 250, 251, NaN, Infinity]) {
    for (const value of ["1849", "1850", "2025", "2100", "2101", "N/A", ""]) {
      for (const order of ["", "player", "to__tal"]) {
        const draft = { ...ranked, limit, value, order };
        for (const evidence of [true, false]) {
          const plan = planQuery(draft, evidence);
          const valid = (evidence ? evidenceQuery : querySchema).safeParse(draft).success;
          assert.equal(Boolean(plan.request), valid);
          assert.equal(Object.keys(plan.issues).length === 0, valid);
        }
      }
    }
  }
});

test("a result must fit the requested page and match the approval mode", () => {
  const page = { data: [{ pts: null }, { pts: 0 }], countCsv: false, modified: null };
  assert.ok(isQueryPage(page, 2, false));
  assert.ok(isQueryPage({ ...page, data: [], modified: "2025" }, 1, false));
  assert.equal(isQueryPage(page, 1, false), false);
  assert.equal(isQueryPage(page, 2, true), false);
  const approved = { ...page, answer: "Highest points on the page" };
  assert.ok(isQueryPage(approved, 2, true));
  assert.equal(isQueryPage(approved, 2, false), false);
  assert.ok(!isQueryPage({ ...approved, answer: " " }, 2, true));
  for (const invalid of [null, "bad", {}, { ...page, countCsv: 1 }, { ...page, modified: [] },
    ...[null, [], [1], 7, "string"].map(row => ({ ...page, data: [row] }))]) {
    assert.equal(isQueryPage(invalid, 2, false), false);
  }
});

test("recovery distinguishes lost access, limits, invalid filters and service errors", () => {
  const message = (status: number, wait = "") => recovery({ status, headers: new Headers({ "retry-after": wait }) });
  assert.match(message(401), /Sign in again/);
  assert.match(message(403), /permissions/);
  assert.match(message(429, "120"), /120 seconds/);
  assert.match(message(429, "-10"), /reset/);
  assert.match(message(429, "secret"), /quota/);
  assert.match(message(422), /filters/);
  assert.match(message(502), /invalid result/);
  assert.match(message(503), /usage/);
});
