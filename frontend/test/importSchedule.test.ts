import test from "node:test";
import assert from "node:assert/strict";
import { scheduleExample, schedule, runSheet } from "../lib/importSchedule.ts";

function run(overrides = {}) {
  const result = schedule({ ...scheduleExample, ...overrides });
  assert.ok(typeof result !== "string");
  return result;
}

test("Parallel sources share memory and retry only the lost chunk", () => {
  const result = run({ fail: "1" });
  assert.equal(result.rows, 4096);
  assert.equal(result.runs[0].start_utc, result.runs[1].start_utc);
  assert.equal(result.lostCalls, 5);
  assert.equal(result.calls, 5 + 4 * 5 + 4 + 2 * 5 + 2);
  assert.deepEqual(result.runs.slice(0, 3).map(r => r.chunk), [1, 1, 1]);
  assert.equal(result.remaining, 0);
  assert.equal(result.finish, "2027-01-04T08:14");
  assert.equal(result.weekends, 2);
  assert.equal(run({ weekdays: false, fail: "1" }).finish, "2027-01-02T08:14");
  assert.equal(runSheet(result.runs).split("\r\n").length, result.runs.length + 1);
});

test("A chunk never straddles a blackout or closing", () => {
  const result = run({ outage: "2027-01-01T08:05", resume: "2027-01-01T08:11", deadline: "2027-01-01" });
  assert.equal(result.runs.length, 2);
  assert.equal(result.remaining, 30000 - 8192);
  assert.equal(result.skipped, 1);
  assert.equal(run({ outage: "2027-01-01T08:02", resume: "2027-01-01T08:10" }).runs[0].start_utc, "2027-01-01T08:10");
});

test("Monthly reserve expires with no carryover, reset keeps its original day", () => {
  const result = run({ start: "2027-01-31", deadline: "2027-04-01", recurring: "1990", second: "0", weekdays: false });
  assert.deepEqual(result.runs.map(r => r.cycle), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  assert.equal(result.remaining, 0);
  assert.ok(result.blocked > 0);
});

test("Invalid date, nonpositive capacity and impossible inputs stop planning", () => {
  for (const values of [{ outage: "2027-01-01T08:10" }, { start: "2027-02-30" }, { recurring: "2000" },
    { fail: "10" }, { bytes: "10000000" }, { page: "0" }, { first: "999999999" }])
    assert.equal(typeof schedule({ ...scheduleExample, ...values }), "string");
});
