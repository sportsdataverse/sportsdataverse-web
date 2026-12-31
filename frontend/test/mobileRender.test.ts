import assert from "node:assert/strict";
import test from "node:test";
import { summarize } from "../scripts/mobile-render.mjs";

function runs() {
  return ["catalog", "availability"].flatMap(route =>
    ["cold", "warm"].flatMap(cache =>
      [11, 13, 12].map((n, i) => ({
        route, cache, run: i + 1, bytes: cache === "cold" ? n * 10 : n,
        lcpMs: n, maxTaskMs: i ? n * 5 : null, elements: 100,
        scripts: [{ path: "/shared", bytes: 4 }, { path: "/" + route, bytes: 6 }],
        routeJS: 0, sharedJS: 0,
      }))));
}

test("mobile medians separate cold and warm bytes, retain raw samples and mark missing timings", () => {
  const samples = runs();
  const medians = summarize(samples);
  assert.deepEqual(medians.map(m => m.bytes), [120, 12, 120, 12]);
  assert.equal(medians[0].maxTaskMs, null);
  assert.deepEqual(samples.slice(0, 3).map(s => s.bytes), [110, 130, 120]);
  for (const sample of samples) {
    assert.equal(sample.sharedJS, 4);
    assert.equal(sample.routeJS, 6);
  }
  assert.throws(() => summarize(samples.slice(1)), /three runs/);
});
