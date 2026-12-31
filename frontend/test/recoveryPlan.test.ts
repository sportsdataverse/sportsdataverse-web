import test from "node:test";
import assert from "node:assert/strict";
import { auditCalendar, recoveryPlan, repairCsv } from "../lib/csvGaps.ts";

const sheet = { headers: ["date", "id"], rows: [["2024-03-01","a"],["2024-03-05","a"],["2024-03-06","b"]],
  duplicates: 0, originals: [] };
const report = auditCalendar(sheet, { date: 0, group: 1, start: "2024-03-01", end: "2024-03-06", schedule: "Weekdays" });
if ("error" in report) throw Error(report.error);
const { byDate } = report;

test("weekend skipped and worst whole-group outage first, breaking ties by oldest", () => {
  const plan = recoveryPlan(byDate, 2, "Any gaps", "Most groups", 2);
  assert.equal(plan.allMissing, 1);
  assert.equal(plan.matches, 4);
  assert.equal(plan.recovered, 3);
  assert.deepEqual(plan.rows.map(r => [r.date, r.remaining]), [["2024-03-04",3],["2024-03-01",2]]);
  assert.ok(repairCsv(plan.rows).includes("2024-03-04,2,0,3,1 2"));
});

test("partial scopes retain whole-file denominator and do not reorder future plans", () => {
  assert.equal(recoveryPlan(byDate, 2, "One group missing", "Oldest first", 10).recovered, 3);
  assert.equal(recoveryPlan(byDate, 2, "Partial coverage", "Newest first", 10).rows[0].date, "2024-03-06");
  assert.equal(recoveryPlan(byDate, 2, "All groups missing", "Newest first", 10).rows[0].remaining, 3);
  assert.equal(recoveryPlan(byDate, 2, "Any gaps", "Oldest first", 10).rows.at(-1)?.remaining, 0);
});
