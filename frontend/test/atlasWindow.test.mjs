import assert from "node:assert/strict";
import test from "node:test";
import { recovery } from "../scripts/atlas-recovery.mjs";

const clock = i => Date.UTC(2026, 0, 1, 0, i * 5);
const stamp = i => new Date(clock(i)).toISOString().replace(".000Z", "Z");
const sample = () => ({
  rollout: stamp(0), alerts: [stamp(-1)], threshold: { value: 100, unit: "connections" },
  servers: 2, intervalSeconds: 300, consumers: ["web", "api"],
  buckets: Array.from({length: 18}, (_, n) => ({
    end: stamp(n - 5), maxima: n < 6 ? [105, 70] : [72, 87], production: 100, preview: 10,
  })),
});

test("per-node headroom is based on the final uninterrupted half hour", () => {
  const input = sample();
  input.buckets.at(-5).maxima[0] = 96;
  input.buckets.at(-3).maxima[1] = 91;
  const result = recovery(input, clock(12));
  assert.deepEqual(result.blockers, []);
  assert.equal(result.status, "review recovery");
  assert.deepEqual(result.headroom, [4, 9]);
  input.buckets.at(-1).maxima[1] = 100;
  const held = recovery(input, clock(12));
  assert.deepEqual(held.headroom, [4, 0]);
  assert.equal(held.status, "open");
});

test("early improvement cannot clear a later alert, idle traffic, gaps or unknown consumers", () => {
  for (const change of [
    r => r.alerts.push(stamp(7)),
    r => r.buckets.slice(-6).forEach(b => { b.production = 0; }),
    r => r.buckets.slice(-6).forEach(b => { b.preview = 12; }),
    r => r.buckets.splice(8, 1),
    r => r.buckets.splice(0, 1),
    r => r.consumers.push("unknown"),
    r => { r.consumers = []; },
    r => { r.threshold = null; },
  ]) {
    const input = sample();
    change(input);
    const result = recovery(input, clock(12));
    assert.equal(result.status, "open");
    assert.ok(result.blockers.length);
    if (!input.threshold) assert.ok(result.blockers.includes("missing threshold"));
  }
  assert.equal(recovery(sample(), clock(15)).status, "open");
  assert.throws(() => recovery({...sample(), alerts: [stamp(13)]}, clock(12)));
});

test("a longer comparison keeps its final six-bucket window", () => {
  const input = sample();
  input.buckets.unshift(...Array.from({ length: 6 }, (_, i) =>
    ({ ...input.buckets[0], end: stamp(i - 11) })));
  const result = recovery(input, clock(12));
  assert.equal(result.status, "review recovery");
  assert.equal(result.recent.start, stamp(6));
  assert.equal(result.after.production, 1200);
});

test("an internal gap blocks otherwise comparable windows", () => {
  const input = sample();
  input.buckets.push(...Array.from({ length: 6 }, (_, i) =>
    ({ ...input.buckets.at(-1), end: stamp(i + 13) })));
  input.buckets.splice(14, 1);
  assert.deepEqual(recovery(input, clock(18)).blockers, ["missing samples"]);
  input.buckets = input.buckets.slice(0, 6);
  assert.equal(recovery(input, clock(18)).before, null);
});

test("a transient early traffic shift suppresses only the adjacent comparison", () => {
  const input = sample();
  input.buckets.slice(6, 12).forEach(b => { b.production = 200; });
  const result = recovery(input, clock(12));
  assert.equal(result.comparableTraffic, false);
  assert.equal(result.peakChange, null);
  assert.equal(result.currentTraffic, true);
  assert.equal(result.status, "review recovery");
});
