import test from "node:test";
import assert from "node:assert/strict";
import { capacityWindow } from "../lib/capacityWindow.ts";

const now = Date.UTC(2026, 0, 3);
const at = (i: number) => new Date(now + i * 300000).toISOString().slice(0, 19) + "Z";
const input = {
  rollout: at(-6), alerts: [at(-7)], consumers: ["web"], limit: 100, servers: 2,
  threshold: { value: 80, unit: "connections" }, intervalSeconds: 300,
  buckets: Array.from({ length: 12 }, (_, i) => ({
    end: at(-i), pilot: i < 6 ? 3 : 0, production: i < 6 ? 110 : 100,
    preview: 0, maxima: [i < 6 ? 40 : 90, 30 + i],
  })),
};
test("peak is per server, from a complete recent window at the 10% boundary", () => {
  const result = capacityWindow(input, now);
  assert.equal(result.coveredSeconds, 1800);
  assert.deepEqual(result.peakByServer, [40, 35]);
  assert.equal(result.comparable, true);
  assert.equal(result.current.pilot, 18);
  assert.equal(result.activeIntervals, 6);
  const more = structuredClone(input);
  more.buckets[0].production++;
  assert.equal(capacityWindow(more, now).comparable, false);
});
test("partial rows, extra identifiers and broken time grids cannot establish comparability", () => {
  for (const patch of [{ pilot: 111 }, { maxima: [1] }, { maxima: [1, 101] }, { token: "absent" },
    { end: at(-1) }, { end: at(1) }, { end: at(-0.5) }]) {
    const buckets = [{ ...input.buckets[0], ...patch }, ...input.buckets.slice(1)];
    assert.throws(() => capacityWindow({ ...input, buckets }, now));
  }
  for (const i of [2, 6]) {
    const result = capacityWindow({ ...input, buckets: input.buckets.filter((_, j) => i !== j) }, now);
    assert.equal(result.complete, false);
    assert.equal(result.comparable, false);
  }
});
