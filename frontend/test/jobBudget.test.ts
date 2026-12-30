import assert from "node:assert/strict";
import test from "node:test";
import { catalog } from "../lib/planCatalog.ts";
import { budgetCsv, budgetLink, examples, jobEstimate, readBudget } from "../lib/jobBudget.ts";

const plans = catalog(null);
const free = plans[0];

test("skip disabled jobs and account for the effective row cap and partial pages", () => {
  const b = readBudget({ page: "5000", retries: "10" })!;
  const r = jobEstimate(free, b);
  assert.equal(r.size, 1000);
  assert.deepEqual(r.details.map(d => d.calls), [4, 11, 0]);
  assert.equal(r.month, 164);
  assert.equal(r.remaining, 736);
  assert.equal(r.rate, 27);
  assert.equal(r.staggered, 11);
  assert.equal(r.peak, 15);
  assert.ok(r.fits);
  const custom = jobEstimate({ ...free, maxRows: null }, b);
  assert.equal(custom.size, 5000);
  assert.equal(custom.month, 72);
});

test("separate starts can solve burst contention without changing the monthly cost", () => {
  const r = jobEstimate(free, readBudget({ j00: "20000", j01: "2", j02: "1" })!);
  assert.equal(r.daily, 50);
  assert.equal(r.month, 80);
  assert.equal(r.minutes, 2);
  assert.deepEqual(r.issues, ["Separate job starts"]);
  assert.equal(jobEstimate(free, readBudget({ j00: "17000" })!).peak, 27);
});

test("maximum schedules retain exact counts and report both daily and monthly overages", () => {
  const jobs = Array.from({ length: 3 }, () => [1000000, 1440, 31]);
  const r = jobEstimate({ ...free, perMinute: 1 }, { jobs, page: 1, reserve: 90, retries: 100 });
  assert.equal(r.month, 267840000000);
  assert.equal(r.minutes, null);
  assert.equal(r.issues.length, 3);
  assert.equal(r.fits, false);
});

test("links round-trip. Missing jobs, repeated parameters and unsafe numbers fail closed", () => {
  for (const jobs of Object.values(examples)) {
    const b = { jobs, page: 1200, retries: 1, reserve: 40 };
    assert.deepEqual(readBudget(Object.fromEntries(new URL(budgetLink(b), "https://example.org").searchParams)), b);
  }
  for (const bad of [{ j00: "0", j10: "0" }, { j00: ["1","2"] }, { j02: "32" }, { page: "1.1" },
    { retries: "-1" }, { reserve: "91" }, { j11: "1e3" }, { j01: "" }]) assert.equal(readBudget(bad), null);
});

test("CSV records all three jobs per offered tier and distinguishes fallback numbers", () => {
  const out = budgetCsv(plans, readBudget({})!);
  assert.equal(out.split("\r\n").length, 1 + 3 * plans.length);
  assert.match(out, /"Free","false"/);
  assert.doesNotMatch(out, /"Scale"/);
});
