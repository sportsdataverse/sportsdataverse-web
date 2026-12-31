import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { test } from "node:test";
import { mongoPoolOptions } from "../lib/mongoPoolOptions.ts";

// Exercise the locked driver's own wait queue and idle checks. Only the
// transport is replaced. Keep the internal driver imports out of the app.
const load = createRequire(import.meta.url);
const { ConnectionPool } = load("mongodb/lib/cmap/connection_pool");
const transport = load("mongodb/lib/cmap/connect");

test("a sixth checkout waits for a return, then five idle loans retire", async t => {
  let idleTime = 0;
  const limits = mongoPoolOptions("mongodb://unused.invalid/");
  const open = t.mock.method(transport, "connect", async ({ id, generation }: { id: number; generation: number }) =>
    Object.assign(new EventEmitter(), {
      id, generation, markAvailable() {}, destroy() {}, idleTime: 0,
    }));
  const server = { topology: { client: { s: {}, options: {} } } };
  const pool = new ConnectionPool(server, { ...limits, hostAddress: "unused.invalid" });
  t.after(() => pool.close());
  const closed: string[] = [];
  pool.on("connectionClosed", ({ reason }: { reason: string }) => closed.push(reason));
  pool.ready();
  const checkout = () => pool.checkOut({ timeoutContext: {} });
  const loans = await Promise.all(Array.from({ length: 5 }, checkout));
  const waiting = checkout();
  await Promise.resolve();
  assert.equal(pool.currentCheckedOutCount, 5);
  assert.equal(pool.waitQueueSize, 1);
  pool.checkIn(loans[0]);
  assert.equal(await waiting, loans[0]);
  assert.equal(open.mock.callCount(), 5);
  for (const loan of loans) {
    pool.checkIn(loan);
    Object.defineProperty(loan, "idleTime", { get: () => idleTime });
  }
  idleTime = limits.maxIdleTimeMS;
  pool.ensureMinPoolSize();
  assert.equal(closed.length, 0);
  idleTime++;
  pool.ensureMinPoolSize();
  assert.deepEqual(closed, Array(5).fill("idle"));
  assert.equal(pool.totalConnectionCount, 0);
});
