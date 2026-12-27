import test from "node:test";
import assert from "node:assert/strict";
import { nextRun, recordRun, recovery, sample, schedule, type ScheduleState } from "../lib/reportSchedule.ts";
import { reportPreview } from "../lib/reportPreview.ts";

const plan = schedule.parse({ zone: "America/New_York", cadence: "weekly", weekday: "0", time: "09:00", format: "parquet" });
const at = (time: string, change = {}) => new Date(nextRun({ ...plan, ...change }, Date.parse(time))).toISOString();

test("local weekly and daily scheduling stays on the wall clock through DST and offset changes", () => {
  assert.equal(at("2025-03-02T14:00Z"), "2025-03-09T13:00:00.000Z");
  assert.equal(at("2025-03-08T12:00Z", { time: "02:30" }), "2025-03-16T06:30:00.000Z");
  assert.equal(at("2025-11-02T05:29Z", { time: "01:30" }), "2025-11-02T05:30:00.000Z");
  assert.equal(at("2025-11-02T05:31Z", { time: "01:30" }), "2025-11-09T06:30:00.000Z");
  assert.equal(at("2025-12-31T16:00Z", { cadence: "daily", zone: "Asia/Kathmandu", time: "00:00" }), "2025-12-31T18:15:00.000Z");
  assert.throws(() => at("2025-01-01", {zone: "bad/zone"}));
  assert.equal(schedule.safeParse({ ...plan, time: "27:00" }).success, false);
});

test("manual runs keep the next date, paused and duplicate ticks do nothing", () => {
  const next = Date.parse("2025-03-02T14:00Z");
  const state: ScheduleState = {plan, next, paused: false, history: []};
  const scheduled = {at: next, run: "scheduled", status: "ready"} as const;
  const manual = recordRun(state, {...scheduled, run: "manual"});
  assert.equal(manual.next, next);
  assert.equal(manual.history.length, 1);
  assert.equal(recordRun({...state, paused: true}, scheduled).history.length, 0);
  const advanced = recordRun(manual, scheduled);
  assert.equal(advanced.next, Date.parse("2025-03-09T13:00Z"));
  assert.equal(recordRun(advanced, scheduled), advanced);
  assert.match(recovery.revoked, /Verify/);
  assert.match(recovery.quota, /resets/);
});

test("CSV uses the reviewed preview columns and the saved request's limit", async () => {
  const lines = (await (await reportPreview("csv", 2)).text()).split("\r\n");
  assert.deepEqual(lines[0].replaceAll('"', "").split(","), Object.keys(sample[0]));
  assert.equal(lines.length, 3);
  assert.equal(lines[1], '"2025","HOU","3974"');
});
