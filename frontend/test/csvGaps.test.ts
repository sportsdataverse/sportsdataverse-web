import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { auditCalendar, bounds, gapCsv, issueCsv, type Calendar } from "../lib/csvGaps.ts";

const settings: Calendar = { date: 0, group: 1, start: "2024-02-28", end: "2024-03-04", schedule: "Daily" };
const file = parseCsv("date,id\n2024-03-01,01\n2024-02-29,01\n2024-02-29,01\n2024-02-30,1\n2024-03-03,1\n2024-04-01,1\n2024-03-02, ");
function report(opts: Partial<Calendar> = {}) {
  const r = auditCalendar(file, { ...settings, ...opts });
  if ("error" in r) throw Error(r.error);
  return r;
}

test("observed bounds skip invalid days, times and timezone text", () => {
  assert.deepEqual(bounds(file, 0), { start: "2024-02-29", end: "2024-04-01" });
  assert.deepEqual(bounds(parseCsv("date\n1900-02-29\n2023-01-01Z\n2024-01-01T00:00:00\n0000-01-01"), 0), { start: "", end: "" });
});

test("group totals partition all expected slots, even when unsorted", () => {
  const { summary, gaps, issues, total, covered } = report();
  assert.equal(total, 12);
  assert.equal(covered, 3);
  assert.equal(gaps.reduce((n, g) => n + g.missing, 0), total - covered);
  assert.deepEqual(summary.map(g => [g.name, g.longest]), [["01", 3], ["1", 4]]);
  assert.deepEqual(issues.map(i => [i.row, i.reason]), [[3, "Repeated date"], [4, "Invalid date"], [6, "Outside range"], [7, "Blank group"]]);
  assert.equal(report({ group: -1 }).covered, 4);
});

test("Friday and Monday form a single scheduled gap and Sunday is excluded", () => {
  const r = report({ schedule: "Weekdays" });
  assert.equal(r.total, 8);
  assert.equal(r.covered, 2);
  assert.deepEqual(r.gaps.at(-1), { id: 2, first: settings.start, last: settings.end, missing: 4 });
  assert.equal(r.issues.find(i => i.row === 5)?.reason, "Off schedule");
});

test("weekly anchor and inclusive end work across time changes", () => {
  const r = report({ schedule: "Weekly", start: "2024-02-29", end: "2024-03-14" });
  assert.equal(r.total, 6);
  assert.equal(r.covered, 1);
  assert.match(gapCsv(r.gaps, "Weekly"), /1,2024-03-07,2024-03-14,2,Weekly/);
});

test("invalid ranges, empty calendars and excessive groups fail before expansion", () => {
  for (const change of [{ date: 1 }, { start: "2024-02-31" }, { end: "2023-12-31" },
    { end: "2040-12-31" }, { schedule: "Weekdays" as const, start: "2024-03-03", end: "2024-03-03" }]) {
    assert.ok("error" in auditCalendar(file, { ...settings, ...change }));
  }
  const many = parseCsv("date,id\n" + Array.from({ length: 201 }, (_, i) => "2024-03-01," + i).join("\n"));
  assert.ok("error" in auditCalendar(many, settings));
});

test("neither download echoes untrusted group labels or rejected dates", () => {
  const r = auditCalendar(parseCsv("date,id\n=PRIVATE,=SECRET"), settings);
  if ("error" in r) throw Error(r.error);
  assert.doesNotMatch(gapCsv(r.gaps, "Daily") + issueCsv(r.issues), /SECRET|PRIVATE/);
  assert.equal(r.gaps[0].missing, 6);
});
