import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import type { Db } from "mongodb";
import { test } from "node:test";
import { recordDbTiming } from "../lib/dbTiming.ts";
import { optionalRead } from "../lib/optionalRead.ts";
import { loadPackages, publicLogo } from "../lib/packageDirectory.ts";

test("checkout delays always log, while fast reads carry the sampling weight", t => {
  const warn = t.mock.method(console, "warn", () => {});
  const info = t.mock.method(console, "info", () => {});
  const sample = t.mock.method(Math, "random", () => 0.99);
  const checkout = { operation: "pool.checkout", outcome: "ok" } as const;
  recordDbTiming({ ...checkout, elapsedMs: 99 });
  assert.equal(info.mock.callCount(), 0);
  recordDbTiming({ ...checkout, elapsedMs: 100 });
  assert.deepEqual(JSON.parse(warn.mock.calls[0].arguments[0]), {
    event: "db.latency", ...checkout, elapsedMs: 100, slow: true, sampleRate: 1,
  });
  sample.mock.mockImplementation(() => 0);
  recordDbTiming({ ...checkout, elapsedMs: 10 });
  assert.equal(JSON.parse(info.mock.calls[0].arguments[0]).sampleRate, 0.05);
});

test("a failed connection is distinguishable from an empty directory", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  assert.equal(await loadPackages(async () => { throw new Error("private detail"); }, "directory"), null);
  assert.equal(log.mock.callCount(), 1);
  const line = log.mock.calls[0].arguments[0];
  assert.doesNotMatch(line, /private detail/);
  const event = JSON.parse(line);
  assert.equal(event.outcome, "error");
  assert.equal(event.sampleRate, 1);
  assert.equal(event.operation, "packages.directory");
});

for (const order of ["api", "directory"] as const) test(`a stalled connection cannot stall ${order} or start a late read`, async (t) => {
  const warning = t.mock.method(console, "warn", () => {});
  const { promise, resolve } = Promise.withResolvers<{ db: Db }>();
  const result = await loadPackages(() => promise, order, 10);
  assert.equal(result, null);
  let queried = false;
  resolve({ get db(): never { queried = true; throw new Error(); } });
  // Drain all pending connection continuations before checking for a late query.
  await setImmediate();
  assert.equal(queried, false);
  assert.equal(warning.mock.callCount(), 1);
  const event = JSON.parse(warning.mock.calls[0].arguments[0]);
  assert.equal(event.operation, `packages.${order}`);
  assert.equal(event.outcome, "timeout");
  assert.equal(event.queryMs, 0);
  assert.equal(event.connectMs, event.elapsedMs);
  assert.equal(event.budgetMs, 10);
});

test("optional reads preserve a real zero and cancel stalled work", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  assert.equal(await optionalRead("optional", 1000, async () => null), null);
  assert.equal(log.mock.calls.length, 0);
  assert.equal(await optionalRead("count", 1000, async () => 0), 0);
  let aborted = false;
  const stalled = await optionalRead("count", 10, (signal) =>
    new Promise<number>((resolve) => {
      signal.addEventListener("abort", () => {
        aborted = true;
        resolve(99);
      });
    })
  );
  assert.equal(aborted, true);
  assert.equal(stalled, null);
});

test("only the retired sdv-py logo URLs follow the asset into docs", () => {
  const root = "https://raw.githubusercontent.com/sportsdataverse/sportsdataverse-py";
  const current = `${root}/main/docs/static/img/sdv-py-logo.png`;
  assert.equal(publicLogo(`${root}/main/sdv-py-logo.png`), current);
  assert.equal(publicLogo(`${root}/master/sdv-py-logo.png`), current);
  assert.equal(publicLogo(current), current);
  const other = "https://raw.githubusercontent.com/sportsdataverse/sdvplot/main/docs/static/img/sdvplot-logo.png";
  assert.equal(publicLogo(other), other);
});
