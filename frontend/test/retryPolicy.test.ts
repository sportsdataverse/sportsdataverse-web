import assert from "node:assert/strict";
import test from "node:test";
import { comparePolicies, initialPolicy } from "../lib/retryPolicy.ts";

const loss = { status: 0, ms: 100, stop: false, explanation: "secret" };
const success = { ...loss, status: 200, ids: [1, 2], cursor: "after-two" };
const scenario = { label: "Interrupted read", steps: [success, loss, { ...success, ids: [2, 3], cursor: "after-three" }] };
function replay(overrides = {}, steps = scenario.steps) {
  const result = comparePolicies({ ...scenario, steps }, { ...initialPolicy, ...overrides });
  assert.ok(typeof result !== "string");
  return result;
}

test("Commit only validated pages and deduplicate records", () => {
  const { fixed } = replay();
  assert.deepEqual([fixed.attempts, fixed.elapsedMs, fixed.waitMs], [3, 800, 500]);
  assert.deepEqual([fixed.records, fixed.duplicates, fixed.checkpoint], [3, 1, "after-three"]);
  assert.equal(replay({ attempts: "2" }).fixed.checkpoint, "after-two");
  const truncated = { ...loss, status: 200, cursor: "bad" };
  assert.equal(replay({}, [success, truncated]).fixed.checkpoint, "after-two");
  assert.doesNotMatch(JSON.stringify(fixed), /secret/);
});

test("Seed replay, exponential caps and server minimums", () => {
  const steps = [loss, loss, success];
  const { seeded, fixed } = replay({ ceiling: "700" }, steps);
  assert.equal(fixed.waitMs, 1200);
  assert.deepEqual(seeded, replay({ ceiling: "700" }, steps).seeded);
  assert.notEqual(seeded.waitMs, replay({ seed: "7", ceiling: "700" }, steps).seeded.waitMs);
  const limited = { ...loss, status: 429, delayMs: 900 };
  const dated = { ...loss, status: 503, resumeAtMs: 3000 };
  assert.equal(replay({ ceiling: "10" }, [limited, success]).seeded.waitMs, 900);
  assert.equal(replay({}, [success, dated, success]).fixed.waitMs, 2800);
});

test("Respect deadline, cancellation, attempts and writes", () => {
  assert.equal(replay({ deadline: "799" }).fixed.attempts, 2);
  assert.equal(replay({ deadline: "800" }).fixed.attempts, 3);
  const cancel = replay({ cancel: "250" }).fixed;
  assert.deepEqual([cancel.elapsedMs, cancel.waitMs, cancel.events.length], [250, 50, 2]);
  assert.equal(replay({ cancel: "750" }).fixed.checkpoint, "after-two");
  assert.equal(replay({ cancel: "0" }).fixed.attempts, 0);
  assert.equal(replay({ method: "POST" }, [loss, success]).fixed.attempts, 1);
  assert.equal(replay({}, [{ ...loss, status: 401 }, success]).fixed.attempts, 1);
  assert.equal(typeof comparePolicies(scenario, { ...initialPolicy, seed: "-1" }), "string");
});
