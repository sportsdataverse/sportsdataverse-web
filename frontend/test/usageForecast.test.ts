import assert from "node:assert/strict";
import test from "node:test";
import { baseline, forecast, resetAfter } from "../lib/usageForecast.ts";

const reset = "2028-02-01";
const days = [0, 10, 5, null, 80].map((attempts, i) => ({
  attempts, date: ["2028-01-04", "2028-01-11", "2028-01-05", "2028-01-07", "2028-01-08"][i], partial: i === 4,
}));
const window = baseline({ reset, days })!;
const plan = { budget: "165", reserve: "10", daily: "10", effective: reset, percent: "100", backfill: "10", date: reset };

test("Forecast respects UTC resets, zero, weekday coverage and exclusions", () => {
  assert.equal(resetAfter("2028-01-31"), "2028-02-29");
  assert.equal(resetAfter("2028-12-31"), "2029-01-31");
  assert.equal(baseline({ reset, days: days.slice(3) }), null);
  assert.equal(window.days.length, 29);
  assert.equal(window.count, 3);
  assert.equal(window.days[0].specific, true);
  assert.equal(window.days[1].specific, false);
  assert.equal(window.days[0].expected, 5);
});

test("One-time import leaves subsequent days alone, can defer to a daily reduction", () => {
  const result = forecast(window, { ...plan, percent: "0", effective: "2028-02-03" });
  assert.ok(typeof result !== "string");
  assert.deepEqual(result.days.slice(0, 4).map(d => d.calls), [15, 5, 0, 0]);
  assert.deepEqual([result.total, result.low, result.high], [20, 10, 30]);
  assert.equal(result.first, reset);
  assert.equal(result.earliest, "2028-02-03");
});

test("Exact reserve fits, overdraw prevents deferral even with daily capacity", () => {
  const fit = forecast(window, { ...plan, daily: "15" });
  assert.ok(typeof fit !== "string");
  assert.equal(fit.total, 155);
  assert.equal(fit.earliest, reset);
  assert.equal(fit.first, undefined);
  const short = forecast(window, { ...plan, daily: "15", budget: "154" });
  assert.ok(typeof short !== "string");
  assert.equal(short.first, "2028-02-29");
  assert.equal(short.consumed, 11);
  assert.equal(short.earliest, undefined);
  assert.equal(typeof forecast(window, { ...plan, date: window.end }), "string");
  assert.equal(typeof forecast(window, { ...plan, daily: "" }), "string");
});

test("A two-digit UTC year cannot expand one billing cycle into centuries", () => {
  for (const reset of ["0001-01-01", "0099-12-01", "0999-01-01", "9000-01-01", "9999-12-31"]) {
    assert.equal(baseline({ reset, days }), null);
  }
  for (const reset of ["1000-01-01", "8999-12-01"]) {
    assert.equal(baseline({ reset, days })?.days.length, 31);
  }
});
