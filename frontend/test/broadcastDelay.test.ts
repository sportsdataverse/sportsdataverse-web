import { test } from "node:test";
import assert from "node:assert/strict";
import { BroadcastDelay } from "../lib/broadcastDelay.ts";
const frame = { cursor: "1", plays: [], presentationMs: 5000 };
test("release once at presentation plus delay even after a reconnect", () => {
  const queue = new BroadcastDelay(30);
  queue.enqueue(frame, 4000);
  queue.enqueue(frame, 6000);
  assert.deepEqual(queue.take(34999, true), []);
  assert.deepEqual(queue.take(35000, true), [frame]);
  queue.enqueue(frame, 40000);
  assert.equal(queue.pending, 0);
});
test("pause, resume, ordering and new feed", () => {
  const queue = new BroadcastDelay(5);
  queue.enqueue(frame, 4000);
  queue.enqueue({ cursor: "2", plays: [] }, 3000);
  queue.paused = true;
  assert.deepEqual(queue.take(20000, true), []);
  queue.paused = false;
  assert.deepEqual(
    queue.take(20000, true).map((x) => x.cursor),
    ["2", "1"],
  );
  const next = new BroadcastDelay(30);
  next.enqueue(frame, 4000);
  assert.equal(next.pending, 1);
});
test("lost access purges a paused feed and prevents stale callbacks", () => {
  const queue = new BroadcastDelay(30);
  queue.enqueue(frame, 4000);
  queue.paused = true;
  assert.deepEqual(queue.take(40000, false), []);
  queue.enqueue(frame, 50000);
  assert.equal(queue.pending, 0);
  assert.throws(() => new BroadcastDelay(200));
});
