import assert from "node:assert/strict";
import test from "node:test";
import { example, minuteCsv, minutes, model, views } from "../lib/workload.ts";

test("daily excess and simultaneous jobs reconcile to both schedules", () => {
  const report = model(example);
  assert.ok(typeof report !== "string");
  assert.deepEqual([report.current.excess, report.best.excess], [184, 0]);
  const rows = minutes(report, "2027-03-01", views[0]);
  assert.deepEqual(rows.map(r => r.minute_utc), ["09:00", "10:00"]);
  assert.match(minuteCsv(rows), /"Job A \(18\) \+ Job B \(16\)","34","4","Job A \(18\)","18","0"/);
  assert.equal(minutes(report, "2027-03-06", views[0]).length, 0);
  assert.equal(minutes(report, "2027-03-06", views[1])[0].calls, 28);
  assert.deepEqual(minutes(report, "2027-03-06", views[2]).map(r => r.suggested_calls), [0, 16, 12, 0, 16]);
  for (const day of report.current.days) {
    const all = minutes(report, day.date, views[2]);
    assert.equal(all.reduce((n, r) => n + r.calls, 0), day.calls);
    assert.equal(all.reduce((n, r) => n + r.suggested_calls, 0), day.calls);
  }
});

test("a single job can exceed the rate without overlapping another job", () => {
  const s = structuredClone(example);
  s.jobs[0].pattern = s.jobs[2].pattern = "Off";
  const r = model({ ...s, rate: "15" });
  assert.ok(typeof r !== "string");
  assert.equal(minutes(r, "2027-03-01", views[1]).length, 0);
  assert.equal(minutes(r, "2027-03-01", views[0])[0].suggested_excess, 1);
  assert.equal(minutes(r, "2027-02-01", views[2]).length, 0);
});
