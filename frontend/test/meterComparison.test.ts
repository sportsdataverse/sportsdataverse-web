import assert from "node:assert/strict";
import test from "node:test";
import { meterComparison } from "../lib/meterComparison.ts";
import { pilotReadiness } from "../lib/pilotReadiness.ts";

const first = "2026-01-01T00:01:00Z", second = "2026-01-01T00:02:00Z";
const sample = {
  start: "2026-01-01T00:00:00Z", intervalSeconds: 60, intervals: 2,
  evidence: "https://github.com/sportsdataverse/sdv-db/issues/99999999", independentSource: "gateway",
  meter: [{ end: second, charged: 0 }, { end: first, charged: 7 }],
  independent: [{ end: first, attempts: 9, unbilled: 2 }, { end: second, attempts: 1, unbilled: 1 }],
};
const now = Date.parse(second);
test("unordered intervals reconcile to the pilot usage contract, including genuine zeroes", () => {
  const result = meterComparison(sample, now);
  assert.deepEqual(result.windows.map(w => w.difference), [0, 0]);
  assert.deepEqual(result.totals, { counted: 7, charged: 7, difference: 0 });
  const scope = { audience: "internal", plans: ["pro"], datasets: ["nba-schedule"] };
  const gates = pilotReadiness({ scope, usage: result.usage }, now).gates;
  assert.deepEqual(gates.filter(g => g.passed).map(g => g.id), ["usage"]);
});
test("a net-zero discrepancy cannot conceal overcharging in a later minute", () => {
  const result = meterComparison({ ...sample, meter: [{ end: first, charged: 6 }, { end: second, charged: 1 }] }, now);
  assert.deepEqual(result.windows.map(w => w.difference), [-1, 1]);
  assert.equal(result.firstMismatch, first);
  assert.equal(result.usage, null);
});
test("missing telemetry, zero traffic and missing proof do not produce receipts", () => {
  const result = meterComparison({ ...sample, meter: [sample.meter[1]] }, now);
  assert.equal(result.missing, 1);
  assert.equal(result.totals, null);
  assert.equal(result.usage, null);
  assert.equal(meterComparison({ ...sample, evidence: undefined }, now).usage, null);
  const zero = { ...sample, start: first, intervals: 1, meter: [sample.meter[0]], independent: [sample.independent[1]] };
  assert.equal(meterComparison(zero, now).usage, null);
});
test("reject unsafe inputs, duplicate timestamps, misaligned samples and incomplete windows", () => {
  for (const patch of [{ token: "omit" }, { independentSource: "meter" }, { intervals: 1501 },
    { meter: [sample.meter[0], sample.meter[0]] }, { meter: [{end: sample.start, charged: 3}] },
    { intervalSeconds: 59 }, { intervalSeconds: 61 }, { independent: [{ end: first, attempts: 1, unbilled: 2 }] }]) {
    assert.throws(() => meterComparison({ ...sample, ...patch }, now));
  }
});
