import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { inventory, sources } from "../scripts/migration-inventory.mjs";
import { review } from "../scripts/migration-review.mjs";

const summary = { records: 415, owners: 2, invalid: 0, beyondPage: 15 };
function database(rows = [summary]) {
  return {
    listCollections: () => ({ toArray: () => sources.map(name => ({ name })) }),
    collection: name => ({
      countDocuments(filter, options) {
        assert.deepEqual(filter, {});
        assert.equal(options.maxTimeMS, 5000);
        return name === "explore_bookmarks" ? 415 : 0;
      },
      aggregate(pipeline, options) {
        assert.equal(name, "explore_bookmarks");
        assert.equal(options.allowDiskUse, false);
        assert.deepEqual(Object.keys(pipeline.at(-1).$project).sort(), ["_id", ...Object.keys(summary)].sort());
        assert.ok(!pipeline.some(stage => stage.$limit || stage.$out || stage.$merge));
        return { toArray: () => rows };
      },
    }),
  };
}

test("inventory preserves explicit zeros, suppresses unknown fields and checks beyond the display limit", async () => {
  const report = await inventory(database([{ ...summary, extra: "private" }]));
  assert.deepEqual(report.bookmarks, summary);
  assert.equal(report.counts.people, 0);
  assert.deepEqual(report.holds, []);
  assert.equal(Object.keys(report.counts).length, sources.length);
});

test("catalog and count failures are unknown, never empty or echoed", async () => {
  const db = database();
  db.listCollections = () => ({ toArray: () => [{ name: "private" }, { name: "people" }] });
  db.collection = () => { throw new Error("private"); };
  const report = await inventory(db);
  assert.equal(report.unclassified, 1);
  assert.equal(report.counts.people, null);
  assert.equal(report.counts.projects, null);
  assert.ok(!JSON.stringify(report).includes("private"));
  assert.equal((await inventory({})).unclassified, null);
});

test("changes between count and grouping or malformed owner evidence hold", async () => {
  for (const rows of [[], [summary, summary], [{ ...summary, records: 413 }],
    [{ ...summary, invalid: 1 }], [{ ...summary, owners: 0 }]]) {
    assert.ok((await inventory(database(rows))).holds.length);
  }
});

const clock = i => Date.UTC(2026, 0, 1, 0, i * 5);
const stamp = i => new Date(clock(i)).toISOString().replace(".000Z", "Z");
function sample() {
  const restore = JSON.parse(readFileSync(new URL("../scripts/migration-check.md", import.meta.url), "utf8")
    .split("```json")[1].split("```")[0]);
  restore.controls.independentReview = true;
  restore.drill.reverseSyncTested = true;
  const envs = ["production", "preview", "development"];
  const group = clients => ({ clients, overlappingClients: 0, pool: 2, monitoring: 2 });
  return {
    restore,
    bindings: {
      scopes: [["production"]],
      rows: envs.map((environment, index) => ({
        environment, project: index + 1, runtime: index + 1, administrator: index + 4,
        deniedReads: envs.filter(e => e !== environment),
        deniedWrites: envs.filter(e => e !== environment),
      })),
    },
    atlas: {
      metrics: {
        rollout: stamp(0), alerts: [stamp(-1)], threshold: { value: 100, unit: "connections" },
        servers: 2, intervalSeconds: 300, consumers: ["web", "api"],
        buckets: Array.from({ length: 18 }, (_, n) => ({
          end: stamp(n - 5), maxima: n < 6 ? [105, 70] : [72, 87], production: 100, preview: 0,
        })),
      },
      budget: { members: 2, warning: 100, limit: 120, reserve: 10, minutes: 30,
        production: group(4), preview: group(0), api: group(2), worker: group(0) },
      poolRetirementVerified: true, openAlerts: 0,
    },
  };
}

test("consistent evidence only requests human review", () => {
  const result = review(sample(), clock(12));
  assert.deepEqual(result.holds, []);
  assert.deepEqual(result.observedHeadroom, [28, 13]);
  assert.equal(result.projectedHeadroom, 66);
  assert.equal(result.status, "REVIEW");
  assert.equal(result.trafficAuthorized, false);
  assert.equal(result.copyAuthorized, false);
});

test("a quiet window alone cannot qualify shared, stale, undercounted or untested stores", () => {
  for (const change of [
    r => r.bindings.scopes.push(["production", "preview"]),
    r => r.bindings.rows[0].project = 2,
    r => r.bindings.rows[1].administrator = 1,
    r => r.bindings.rows[1].deniedWrites = ["production", "production"],
    r => r.bindings.rows[2].deniedReads = [],
    r => r.atlas.openAlerts = 1,
    r => delete r.atlas.poolRetirementVerified,
    r => r.atlas.budget.preview.clients = 1,
    r => r.atlas.budget.production.overlappingClients = 2,
    r => r.atlas.budget.production.clients = 50,
    r => r.atlas.budget.warning = 99,
    r => r.atlas.budget.members = 3,
    r => r.atlas.metrics.buckets.at(-1).maxima[1] = 100,
    r => r.atlas.metrics.alerts.push(stamp(9)),
    r => r.restore.drill.reverseSyncTested = false,
    r => r.restore.controls.deletionReplayed = false,
  ]) {
    const input = sample();
    change(input);
    assert.equal(review(input, clock(12)).status, "HOLD", String(change));
  }
  assert.equal(review(sample(), clock(30)).status, "HOLD");
});
