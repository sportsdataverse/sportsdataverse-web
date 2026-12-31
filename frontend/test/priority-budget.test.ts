import assert from "node:assert/strict";
import test from "node:test";
import { catalog } from "../lib/planCatalog.ts";
import { jobCapacity, jobEstimate, readBudget } from "../lib/jobBudget.ts";

const free = catalog(null)[0];
test("replacement ceilings account for retry rounding, other jobs and the route cap", () => {
  const b = readBudget({ page: "5000", retries: "10" })!;
  const c = jobCapacity(jobEstimate(free, b), b, 0);
  assert.deepEqual([c.monthly, c.daily, c.minute], [28, 38869, 16]);
  assert.deepEqual([c.together, c.separate, c.change], [14000, 24000, 11500]);
  assert.equal(c.limit, "Combined minute");
  const next = readBudget(Object.fromEntries(new URL(c.link!, "https://example.org").searchParams))!;
  assert.ok(jobEstimate(free, next).fits);
  next.jobs[0][0]++;
  assert.equal(jobEstimate(free, next).fits, false);
});

test("capacity is conditional on the other jobs and cannot bypass the form maximum", () => {
  const b = readBudget({ j10: "50000" })!;
  const c = jobCapacity(jobEstimate(free, b), b, 0);
  assert.deepEqual([c.together, c.separate, c.link], [0, 0, null]);
  const huge = jobEstimate({ ...free, monthlyCalls: 10000000, perMinute: 100000 }, b);
  assert.equal(jobCapacity(huge, b, 2).together, 1000000);
});
