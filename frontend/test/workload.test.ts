import assert from "node:assert/strict";
import test from "node:test";
import { dailyCsv, example, jobCsv, model, type Schedule } from "../lib/workload.ts";

function run(schedule: Schedule) {
  const result = model(schedule);
  if (typeof result === "string") assert.fail(result);
  return result;
}

test("one minute resolves weekday overlap without changing the monthly volume", () => {
  const { current, best, breakdown } = run(example);
  assert.equal(current.total, 68 * 23 + 44 * 8);
  assert.equal(best.total, current.total);
  assert.deepEqual([current.peak, current.over, best.peak, best.over], [34, 46, 18, 0]);
  assert.deepEqual(breakdown.map(j => j.proposed), ["09:00", "09:01", "09:02"]);
  assert.deepEqual(breakdown.map(j => j.monthly), [828, 992, 96]);
  assert.equal(current.days.at(-1)?.remaining, 84);
});

test("minute and monthly limits are inclusive and distinct", () => {
  const { current } = run({ ...example, budget: "68", rate: "34" });
  assert.equal(current.over, 0);
  assert.equal(current.days[0].remaining, 0);
  assert.equal(current.days[1].remaining, -68);
});

test("disabled slots cannot consume calls or add delays", () => {
  const s = structuredClone(example);
  s.jobs[0].pattern = "Off";
  s.jobs[0].start = "";
  const { best, breakdown } = run(s);
  assert.equal(best.total, 1088);
  assert.deepEqual(breakdown.map(j => j.proposed), ["09:00", "09:01"]);
  s.jobs.forEach(j => j.pattern = "Off");
  assert.match(String(model(s)), /Enable/);
});

test("reject invalid dates, estimates and clock values", () => {
  for (const patch of [{ month: "2027-13" }, { rate: "0" }, { budget: "1e4" }, { jobs: [] }])
    assert.equal(typeof model({ ...example, ...patch }), "string");
  for (const patch of [{ interval: "0" }, { start: "24:00" }, { runs: "1441" }, { calls: "-5" }, { pattern: "Weekly" }]) {
    const s = structuredClone(example);
    Object.assign(s.jobs[0], patch);
    assert.match(String(model(s)), /Job A/);
  }
});

test("last minute is allowed but shifting to the next date is not", () => {
  const s = structuredClone(example);
  for (const job of s.jobs) Object.assign(job, { start: "23:59", runs: "1" });
  assert.equal(run(s).best.gap, 0);
  s.jobs[1].runs = "2";
  assert.match(String(model(s)), /crosses midnight/);
});

test("calendar weights reflect leap day, idle days and real weekends", () => {
  const s = structuredClone(example);
  s.jobs[0].pattern = s.jobs[1].pattern = "Off";
  for (const year of [2027, 2028]) {
    for (let m = 0; m < 12; m++) {
      s.month = new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 7);
      const r = run(s);
      const days = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
      const weeks = Math.floor(days / 7), first = new Date(Date.UTC(year, m, 1)).getUTCDay();
      const tail = Array.from({ length: days % 7 }, (_, i) => (first + i) % 7);
      const weekends = 2 * weeks + tail.filter(d => d === 0 || d === 6).length;
      assert.equal(r.current.days.length, days);
      assert.equal(r.current.total, 12 * weekends);
      assert.equal(r.current.days.filter(d => !d.firstPeak).length, days - weekends);
    }
  }
});

test("exports contain the exact schedule and calendar balances", () => {
  const report = run(example);
  const days = dailyCsv(report).split("\r\n");
  assert.equal(days.length, 32);
  assert.match(days[1], /"2027-03-01","68","2000","1932","30","34","09:00","2","1","18","09:00","0"/);
  assert.match(jobCsv(report), /"Job B","Daily","31","09:00","09:01","16","2","60","992"/);
});
