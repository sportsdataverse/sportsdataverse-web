import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../lib/planCatalog.ts";
import { economics, economicsCsv, readCosts } from "../lib/projectEconomics.ts";

const plans = catalog(null);
const sample = {
  plan: plans.find(p => p.name === "plus")!,
  firstMinute: null, firstMonthly: null,
  months: [3, 4, 5, 6, 7, 8].map((projects, i) => ({ month: i + 1, projects })),
};
const costs = { hourly: 6000, setup: 1, monthly: 10, saved: 20, extra: 500 };

test("calculate the full plan cost, setup once, monthly upkeep and earliest cumulative break-even", () => {
  const result = economics(sample, costs);
  assert.equal(result.projectMonths, 33);
  assert.equal(result.committed, 60);
  assert.equal(result.unitCost, 1.82);
  assert.equal(result.minutes, 540);
  assert.equal(result.net, 480);
  assert.equal(result.payback, 2);
  assert.equal(result.minimum, 6);
  assert.equal(result.minimumRate, 6.67);
  assert.ok(economics(sample, { ...costs, saved: 5 }).net! < 0);
  assert.match(economicsCsv([{ report: sample, estimate: result }], costs), /"1.82","480.00","6.67","2","6"/);
});

test("withhold payback for an unknown hourly value, a contract floor or a blocked month", () => {
  for (const report of [{ ...sample, firstMonthly: 6 }, { ...sample, firstMinute: 1 },
    { ...sample, plan: plans.find(p => !!p.priceFrom)! }]) {
    const result = economics(report, costs);
    assert.equal(result.net, null);
    assert.equal(result.payback, null);
    assert.equal(result.minimum, null);
  }
  assert.equal(economics(sample, { ...costs, hourly: null }).net, null);
  assert.equal(economics(sample, { ...costs, hourly: 0 }).net, -60);
  assert.equal(economics(sample, { ...costs, hourly: 0 }).minimum, null);
});

test("cost parser distinguishes zero, omitted time value, fractional dollars and invalid units", () => {
  const form = new FormData();
  for (const key of ["setup","monthly","saved","extra"]) form.set(key,"0");
  assert.equal(readCosts(form).hourly, null);
  form.set("hourly","11.99");
  assert.equal(readCosts(form).hourly, 1199);
  form.set("hourly","0");
  assert.equal(readCosts(form).hourly, 0);
  for (const value of ["-1","1e3","1.001","10001"]) {
    form.set("hourly",value);
    assert.throws(() => readCosts(form));
  }
});
