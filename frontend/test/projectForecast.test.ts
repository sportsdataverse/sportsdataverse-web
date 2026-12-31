import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../lib/planCatalog.ts";
import { readBudget } from "../lib/jobBudget.ts";
import { projectCsv, projectForecast, readDemand } from "../lib/projectForecast.ts";

const free = catalog(null)[0];
const schedule = readBudget({})!;
const demand = { projects: 3, additions: 1, sharing: 2, months: 6, otherCalls: 0, otherPeak: 0 };

test("a partially filled group needs a full schedule and the minute threshold binds first", () => {
  const result = projectForecast(free, schedule, demand);
  assert.deepEqual(result.months.map(m => m.groups), [2,2,3,3,4,4]);
  assert.deepEqual(result.months.map(m => m.projects), [3,4,5,6,7,8]);
  assert.equal(result.firstDirect, 1);
  assert.equal(result.firstMinute, 3);
  assert.equal(result.firstMonthly, null);
  assert.equal(result.sharedLimit, 4);
  assert.equal(result.saved, (33 - 18) * (3 * 30 + 10 * 4));
  const download = projectCsv([result], schedule, demand);
  assert.equal(download.split("\r\n").length, 7);
  assert.doesNotMatch(download, /hourly|time_value|setup|expense/);
});

test("other calls are counted once and equality at both limits is allowed", () => {
  const exact = { ...demand, otherCalls: 640, otherPeak: 1 };
  const report = projectForecast(free, schedule, exact);
  assert.equal(report.months[0].remaining, 0);
  assert.equal(report.months[0].spare, 0);
  assert.equal(report.firstMonthly, 3);
  assert.equal(report.binding, "Monthly and minute");
  assert.equal(projectForecast(free, schedule, { ...exact, otherCalls: 641 }).firstMonthly, 1);
  assert.equal(projectForecast(free, schedule, { ...demand, sharing: 1 }).saved, 0);
});

test("retries round up per run and the route cannot exceed the plan page cap", () => {
  const report = projectForecast(free, { ...schedule, page: 5000, retries: 10 }, demand);
  assert.equal(report.size, 1000);
  assert.equal(report.months[0].calls, 2 * (4 * 30 + 11 * 4));
  const large = projectForecast(free, { ...schedule, page: 1, retries: 100,
    jobs: Array(3).fill([1000000,1440,31]) }, { ...demand, projects: 100, additions: 100, months: 12, sharing: 100 });
  assert.ok(Number.isSafeInteger(large.saved));
  assert.equal(large.sharedLimit, 0);
});

test("reject impossible traffic, empty months and fractional groups", () => {
  const input = new FormData();
  for (const [k,v] of Object.entries(demand)) input.set(k, String(v));
  assert.deepEqual(readDemand(input), demand);
  for (const [name, value] of [["otherPeak","2"], ["otherCalls","1"], ["months","0"], ["sharing","2.5"]]) {
    const data = new FormData();
    for (const [k,v] of input.entries()) data.set(k,v);
    data.set(name, value);
    assert.throws(() => readDemand(data));
  }
});
