import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogSchedule } from "../scripts/lib/catalog-schedule.mjs";

// Projected from the catalog workflow history on 2026-12-21.
const success = { event: "schedule", status: "completed", conclusion: "success" };
const latest = { ...success, id: 50842156803, created_at: "2026-12-21T16:07:59Z" };
const older = { ...success, id: 50741986344, created_at: "2026-12-21T06:19:31Z" };
const manual = { ...success, event: "workflow_dispatch", id: 50505478734, created_at: "2026-12-19T15:33:12Z" };
const now = Date.parse(latest.created_at);
const boundary = { ...older, created_at: new Date(now - 90 * 60_000).toISOString() };

test("a stale success stays stale after a rerun and a manual dispatch cannot fill the gap", () => {
  const history = [latest, { ...older, updated_at: latest.created_at }, manual];
  assert.deepEqual(catalogSchedule(history, now), {
    latest: history.slice(0, 2), fresh: 1, failed: false, healthy: false,
  });
  assert.equal(catalogSchedule([manual], Date.parse(manual.created_at)).fresh, 0);
});

test("two scheduled successes count through 90 minutes, no longer", () => {
  assert.ok(catalogSchedule([latest, boundary], now).healthy);
  assert.equal(catalogSchedule([latest, boundary], now + 1).healthy, false);
  assert.equal(catalogSchedule([], now).healthy, false);
});

test("a failed run cannot be skipped and queued runs do not count", () => {
  const failed = { ...latest, conclusion: "failure" };
  assert.equal(catalogSchedule([failed, boundary], now).healthy, false);
  assert.equal(catalogSchedule([failed, boundary], now).failed, true);
  assert.equal(catalogSchedule([{ ...latest, status: "queued" }, boundary], now).fresh, 1);
});

test("invalid history is unknown, never healthy", () => {
  assert.throws(() => catalogSchedule(null, now));
  assert.throws(() => catalogSchedule([latest, latest], now));
  assert.throws(() => catalogSchedule([latest], now - 1));
});
