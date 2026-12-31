import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test, type TestContext } from "node:test";
import type { MongoClient } from "mongodb";
import { monitorPool } from "../lib/dbTiming.ts";

function listen(t: TestContext) {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  t.mock.method(Math, "random", () => 0.99);
  const events: string[] = [];
  for (const level of ["info", "warn", "error"] as const) {
    t.mock.method(console, level, (line: string) => events.push(line));
  }
  return {
    advance: (ms: number) => { now += ms; },
    records: (name: string) => events.map(line => JSON.parse(line)).filter(row => row.event === name),
    events,
  };
}

function fakePool() {
  const driver = new EventEmitter();
  monitorPool(driver as unknown as MongoClient);
  return driver;
}

test("pool clears report aggregate checkout peaks and socket churn across servers once", t => {
  const { records, advance, events } = listen(t);
  const pool = fakePool();
  monitorPool(pool as unknown as MongoClient);
  for (const address of ["private-A", "private-B"]) {
    pool.emit("connectionCreated", { address });
    pool.emit("connectionCheckedOut", { address, durationMS: 4 });
  }
  pool.emit("connectionCheckedIn");
  pool.emit("connectionClosed", { reason: "idle" });
  assert.deepEqual(events, []);
  advance(20);
  pool.emit("connectionPoolCleared", { address: "private-A", serviceId: "private" });
  assert.deepEqual(records("db.pool.pressure"), [{
    event: "db.pool.pressure", windowMs: 20, checkedOut: 1, peakCheckedOut: 2,
    created: 2, closed: 1, idleClosed: 1, clears: 1, checkoutTimeouts: 0, checkoutErrors: 0,
  }]);
  assert.equal(pool.listenerCount("connectionPoolCleared"), 1);
});

test("pressure bursts are coalesced without dropping or leaking checkout latency data", t => {
  const { records, advance, events } = listen(t);
  const pool = fakePool();
  pool.emit("connectionCheckedOut", { durationMS: 1 });
  pool.emit("connectionCheckOutFailed", { reason: "timeout", durationMS: 5000 });
  pool.emit("connectionCheckedIn");
  pool.emit("connectionClosed", { reason: "error" });
  advance(59_999);
  pool.emit("connectionPoolCleared", { address: "private" });
  pool.emit("connectionCheckOutFailed", { reason: "private", durationMS: 8, error: new Error("private") });
  pool.emit("connectionCheckOutFailed", { reason: "timeout", durationMS: 5000 });
  assert.equal(records("db.pool.pressure").length, 1);
  advance(1);
  pool.emit("connectionCheckedOut", { durationMS: 101 });
  assert.equal(records("db.pool.pressure")[0].checkoutTimeouts, 1);
  assert.deepEqual(records("db.pool.pressure")[1], {
    event: "db.pool.pressure", windowMs: 60_000, checkedOut: 1, peakCheckedOut: 1,
    created: 0, closed: 1, idleClosed: 0, clears: 1, checkoutTimeouts: 1, checkoutErrors: 1,
  });
  assert.deepEqual(records("db.latency").map(row => [row.outcome, row.sampleRate]),
    [["timeout", 1], ["error", 1], ["timeout", 1], ["ok", 1]]);
  advance(60_000);
  pool.emit("connectionCheckedOut", { durationMS: 1 });
  assert.equal(records("db.pool.pressure").length, 2);
  assert.doesNotMatch(events.join(" "), /private/);
});

test("independent clients report immediately and cancelled starts do not inflate loans", t => {
  const { records } = listen(t);
  const first = fakePool();
  const second = fakePool();
  first.emit("connectionCheckedOut", { durationMS: 1 });
  first.emit("connectionPoolCleared");
  second.emit("connectionCheckOutStarted");
  second.emit("connectionPoolCleared");
  assert.deepEqual(records("db.pool.pressure").map(row => row.checkedOut), [1, 0]);
});

test("monitoring heartbeats and checkout starts never count as application loans", t => {
  const { records } = listen(t);
  const pool = fakePool();
  pool.emit("serverHeartbeatStarted", {});
  pool.emit("serverHeartbeatSucceeded", {});
  pool.emit("serverHeartbeatFailed", {});
  pool.emit("connectionCheckOutStarted", {});
  pool.emit("connectionPoolCleared", {});
  const [summary] = records("db.pool.pressure");
  assert.equal(summary.peakCheckedOut, 0);
  assert.equal(summary.checkedOut, 0);
  assert.equal(summary.created, 0);
  assert.equal(records("db.latency").length, 0);
});
