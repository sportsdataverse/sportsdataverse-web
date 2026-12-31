import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/pool-signals.mjs", import.meta.url));
const run = (...rows: unknown[]) => spawnSync(process.execPath, [script], {
  encoding: "utf8", input: rows.map(row => JSON.stringify(row)).join("\n"),
});
const start = "2026-12-31T10:00:00Z";
const end = "2026-12-31T10:05:00Z";
const fixture = {
  type: "db.latency.window", start, end, message: "private",
  samples: Array.from({ length: 100 }, (_, i) => ({
    operation: "pool.checkout",
    elapsedMs: i < 50 ? 1 : 120,
    outcome: i === 99 ? "timeout" : i === 98 ? "error" : "ok",
    sampleRate: i < 50 ? 0.05 : 1,
  })),
  cold: { connectionAttempts: 6, coldRuntimes: 4 },
  sockets: { created: 10, closed: 4, idleClosed: 3 },
  pairedReads: ["private", "other"].map(staticRegion => ({
    staticRegion, packageRegion: "private", packageMs: 15, staticMs: 5,
  })),
  retirement: {
    environment: "staging",
    burst: { lastReturn: start, observedUntil: end, idleLimitMs: 60000, created: 5, idleClosed: 5 },
  },
};

test("incident export weights the fast path and excludes mismatched regions and private fields", () => {
  const result = run({ ...fixture, start: end, end: "2026-12-31T10:10:00Z",
    sockets: { created: 7, closed: 5, idleClosed: 5 }, retirement: undefined }, fixture);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /private|other|message|samples/);
  const [first, second] = JSON.parse(result.stdout).windows;
  // 50 fast events represent 1,000 checkouts, plus 50 fully sampled slow events.
  assert.deepEqual(first.checkout, {
    observed: 100, estimatedCalls: 1050, medianMs: 1, p95Ms: 1, timeouts: 1, errors: 1,
    timeoutFraction: 1 / 1050, failureFraction: 2 / 1050,
  });
  assert.equal(first.cold.attemptsPerColdRuntime, 1.5);
  assert.deepEqual(first.reads, { matched: 1, excluded: 1, medianDeltaMs: 10 });
  assert.equal(first.idle.allRetired, true);
  assert.deepEqual(second.churnChange, { created: -3, closed: 1 });
});

test("gaps, partial staging observations and sparse windows remain unknown", () => {
  const sparse = { ...fixture, samples: fixture.samples.slice(0, 2), cold: undefined,
    retirement: { ...fixture.retirement, burst: { ...fixture.retirement.burst,
      observedUntil: "2026-12-31T10:00:30Z", idleClosed: 0 } } };
  const result = run(sparse, { ...sparse, start: "2026-12-31T10:10:00Z", end: "2026-12-31T10:15:00Z", retirement: undefined });
  assert.equal(result.status, 0, result.stderr);
  const { windows, questions } = JSON.parse(result.stdout);
  assert.equal(windows[0].checkout.p95Ms, null);
  assert.equal(windows[0].checkout.failureFraction, null);
  assert.equal(windows[0].idle.allRetired, null);
  assert.equal(windows[1].churnChange, null);
  assert.ok(questions.length >= 4);
});

test("raw logs, invalid aggregates, production bursts and overlapping snapshots fail closed", () => {
  for (const rows of [[{ type: "log", message: "private" }], [fixture, fixture],
    [{ ...fixture, retirement: { ...fixture.retirement, environment: "production" } }],
    [{ ...fixture, sockets: { created: 1, closed: 0, idleClosed: 1 } }]]) {
    const result = run(...rows);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /private/);
  }
});
