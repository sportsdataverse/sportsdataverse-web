import { test } from "node:test";
import assert from "node:assert/strict";
import { loadAccount, type Usage } from "../lib/accountKeys.ts";
import { usageSnapshot, jobEstimate, jobSummary } from "../lib/usagePlanner.ts";

const owner = "email:private@example.org";
const usage: Usage = {
  owner, tier: "custom", metered: true, period: "2028-02",
  quota: 1000, used: 200, remaining: 800, reset_at: "2028-03-01T00:00:00+00:00",
  rate_per_min: 22, keys: [{ key_id: "private-key", calls: 200 }],
};
const now = Date.parse("2028-02-05T12:00:00Z");
const snapshot = (patch: Partial<Usage> = {}, at = now) => usageSnapshot({ ...usage, ...patch }, owner, at);
const s = snapshot()!;
const job = { runs: 4, pages: 5, days: 3 };

test("account loading rejects missing or cross-owner usage and key lists", async () => {
  for (const [usageOwner, keyOwner] of [[owner, owner], [owner, "other"], ["other", owner], [owner, undefined], [undefined, owner]]) {
    const result = await loadAccount(async (_, path) => Response.json(
      path.endsWith("/usage") ? { ...usage, owner: usageOwner }
        : path.endsWith("/keys") ? { keys: [], owner: keyOwner } : null,
    ), owner);
    assert.equal("usage" in result, usageOwner === owner && keyOwner === owner);
  }
});

test("pooled balance, partial days and leap-month pace use UTC", () => {
  assert.equal(s.left, 800);
  assert.equal(s.days, 25);
  assert.equal(s.minutesLeft, 24.5 * 1440);
  assert.equal(s.daily, 32);
  assert.deepEqual(s.pace, { perDay: 44.44, projected: 1289, runsOut: "2028-02-23" });
  assert.equal(s.asOf, "2028-02-05 12:00");
  assert.equal(s.rate, 22);
});

test("stale, inconsistent or malformed readings cannot produce a budget", () => {
  for (const patch of [
    { owner: undefined }, { owner: "other" }, { metered: false }, { period: "2028-01" },
    { quota: null }, { used: -1 }, { quota: 2 ** 53 }, { used: 0.5 }, { used: NaN },
    { remaining: 799 }, { remaining: undefined }, { reset_at: null }, { reset_at: "not a date" },
    { reset_at: "2028-03-01T00:00:00" }, { reset_at: "2028-03-01T01:00:00+01:00" },
    { reset_at: "2028-04-01T00:00:00Z" },
  ]) assert.equal(snapshot(patch), null);
  for (const at of [NaN, Infinity, -1, Number.MAX_SAFE_INTEGER, Date.parse(usage.reset_at!)])
    assert.equal(snapshot({}, at), null);
});

test("new UTC months suppress projections until 24 hours have passed", () => {
  const first = Date.parse("2028-02-01T00:00:00Z");
  assert.equal(snapshot({}, first)?.pace, null);
  assert.equal(snapshot({}, first + 86_399_999)?.pace, null);
  assert.equal(snapshot({}, first + 86_400_000)?.pace?.projected, 5800);
  const final = snapshot({}, Date.parse("2028-02-29T23:59:59Z"))!;
  assert.equal(final.days, 1);
  assert.equal(final.daily, 800);
  assert.equal(final.minutesLeft, 1);
  assert.equal(final.pace?.runsOut, null);
  assert.equal(snapshot({ reset_at: "2029-01-01T00:00:00Z", period: "2028-12" },
    Date.parse("2028-12-01T00:00:00Z"))?.days, 31);
});

test("zero quota, overage and idle accounts do not divide by zero", () => {
  for (const used of [0, 50]) {
    const data = snapshot({ used, quota: 0, remaining: 0 })!;
    assert.equal(data.left, 0);
    assert.equal(data.excess, used);
    assert.equal(data.pace, null);
    assert.equal(jobEstimate(data, job)?.maxRuns, 0);
  }
  assert.deepEqual(snapshot({ used: 0, remaining: 1000 })?.pace, { perDay: 0, projected: 0, runsOut: null });
  assert.equal(snapshot({ used: 1001, remaining: 0 })?.excess, 1);
});

test("a rounded month-end estimate must not hide exhaustion before reset", () => {
  const low = snapshot({ used: 2, quota: 3, remaining: 1 }, Date.parse("2028-02-20T00:00:00Z"))!;
  assert.equal(low.pace?.projected, 3);
  assert.equal(low.pace?.runsOut, "2028-02-29");
  const exact = snapshot({ used: 1, quota: 29, remaining: 28 }, Date.parse("2028-02-02T00:00:00Z"))!;
  assert.equal(exact.pace?.runsOut, null);
});

test("the verified rate and quota constrain cadence independently", () => {
  assert.deepEqual(jobEstimate(s, job), { calls: 60, peak: 20, affordable: 160, maxRuns: 4, shortfall: 0, burst: false });
  assert.equal(jobEstimate(s, { ...job, pages: 11, runs: 2 })?.burst, false);
  assert.equal(jobEstimate(s, { ...job, pages: 23, runs: 1 })?.maxRuns, 0);
  const highRate = snapshot({ rate_per_min: 999 })!;
  assert.deepEqual(jobEstimate(highRate, { runs: 3, pages: 21, days: 20 }),
    { calls: 1260, peak: 63, affordable: 38, maxRuns: 1, shortfall: 460, burst: false });
  assert.equal(jobEstimate(highRate, { runs: 8, pages: 5, days: 20 })?.shortfall, 0);
  for (const rate of [0, null, NaN, -1, 1.2]) {
    assert.equal(jobEstimate(snapshot({ rate_per_min: rate })!, job)?.burst, null);
  }
});

test("never offer an invalid, out-of-period or unsafe job estimate", () => {
  for (const patch of [
    { days: 26 }, { runs: 1.2 }, { runs: -1 }, { pages: 0 }, { days: NaN }, { days: Infinity },
    { runs: Number.MAX_SAFE_INTEGER }, { pages: 2 ** 53 },
  ]) assert.equal(jobEstimate(s, { ...job, ...patch }), null);
});

test("recommendations fit both known limits and one extra run per day exceeds at least one", () => {
  for (let pages = 1; pages < 35; pages++) {
    for (let days = 1; days <= s.days; days++) {
      const { maxRuns } = jobEstimate(s, { ...job, pages, days })!;
      assert.ok(maxRuns * pages <= s.rate!);
      assert.ok(maxRuns * pages * days <= s.left);
      assert.ok((maxRuns + 1) * pages > s.rate! || (maxRuns + 1) * pages * days > s.left);
    }
  }
});

test("client props and clipboard summary exclude owner, tier and key information", () => {
  for (const rate of [null, 22]) {
    const data = snapshot({ rate_per_min: rate })!;
    const plan = { runs: 10, pages: 30, days: 4 };
    const summary = jobSummary(data, plan, jobEstimate(data, plan)!);
    assert.match(summary, /Short by 400 calls/);
    assert.match(summary, rate ? /Above the 22 calls/ : /Rate limit unknown/);
    assert.doesNotMatch(JSON.stringify(data) + summary, /private|email:|custom|key_id|owner/);
  }
});
