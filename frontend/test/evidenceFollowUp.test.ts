import test from "node:test";
import assert from "node:assert/strict";
import { citedRows, followUp } from "../lib/workspaceEvidence.ts";
import { csv, initialQuery } from "../lib/workspaceQuery.ts";

const query = { ...initialQuery("nba", "player_stats"), limit: 5, order: "pts", descending: true, column: "season", value: "2025" };

test("follow-ups preserve the metric, direction and dataset and replace a single filter", () => {
  assert.deepEqual(followUp("What about 2024?", query), {query: {...query, value:"2024"}});
  assert.deepEqual(followUp("where minutes >= 500", query), {query: {...query, column:"minutes", operator:"gte", value:"500"}});
  assert.deepEqual(followUp("Show 3 rows", query), {query: {...query, limit:3}});
  for (const text of ["What about Smith?", "where player_name = John", "limit to 26", "in 1000", "where pts > 0 and minutes > 1"]) {
    assert.ok("clarify" in followUp(text, query));
  }
});

test("cited CSV and the chart preserve source numbers across missing values", () => {
  const exported = citedRows([{id: 1}, {id: 2, pts: 8.25}, {id: 3, pts: 0}]);
  assert.equal(csv(exported), '"Source row","id","pts"\r\n"1","1",""\r\n"2","2","8.25"\r\n"3","3","0"');
  assert.deepEqual(citedRows([{"Source row": 71}]), [{"Source row #": 1, "Source row": 71}]);
});
