import { firstSaveReview } from "../scripts/first-save.mjs";
import { batchPlan, cohortReview } from "../scripts/migration-capacity.mjs";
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

test("simulated pages stop when traffic, measurement or capacity changes", () => {
  const { atlas } = sample();
  const p = { measuredAt: clock(12), queueDepth: 0, servingP95Ms: 35, maxServingP95Ms: 80,
    pendingWrites: 0, sourceRowUpperBytes: 1500, pageByteLimit: 75000, socketsPerMember: 2, requestedRows: 110 };
  const plan = batchPlan(atlas, p, clock(12));
  assert.deepEqual(plan, { holds: [], rows: 50, copyAuthorized: false });
  assert.equal(batchPlan(atlas, { ...p, pageByteLimit: 200000 }, clock(12)).rows, 100);
  for (const delta of [{ measuredAt: clock(12) - 5001 }, { measuredAt: clock(12) + 1 },
    { queueDepth: 1 }, { servingP95Ms: 80 }, { pendingWrites: 1 }, { sourceRowUpperBytes: 75001 },
    { socketsPerMember: 13 }]) assert.equal(batchPlan(atlas, { ...p, ...delta }, clock(12)).rows, 0);
  // Count reserve on both the modeled and measured side.
  assert.equal(batchPlan(atlas, { ...p, socketsPerMember: 3 }, clock(12)).rows, 0);
  atlas.metrics.buckets.forEach(b => { b.maxima = [15, 15]; });
  atlas.budget.reserve = 74; // Projected headroom is now only two.
  assert.equal(batchPlan(atlas, p, clock(12)).rows, 0);
  atlas.metrics.threshold = null;
  assert.equal(batchPlan(atlas, p, clock(12)).rows, 0);
});

function candidate() {
  return {
    windowEndHour: 96, minimumPerHour: 5, limitMs: 100,
    hours: Array.from({ length: 48 }, (_, i) => ({
      hour: i + 48, comparisons: 10, mismatches: 0, failures: 0, skippedForLoad: 0, p95Ms: 25,
    })),
    verifiedOwners: 50, unmapped: 0, duplicateOwners: 0, missingRows: 0, unexpectedRows: 0,
    deletedRowsRevived: 0, writeFenceVerified: true, reverseReplayVerified: true,
    isolationVerified: true, restoreVerified: true, staffTrialVerified: true, staffHours: 24,
    eligibleCustomers: 40, requestedCustomers: 2,
  };
}

test("48 complete, recent, busy and correct hours precede even a staff review", () => {
  const now = 96 * 3600000;
  for (const change of [
    t => t.windowEndHour++, t => t.hours[4].hour--, t => t.hours[3].mismatches++,
    t => t.hours[25].failures++, t => t.hours[16].p95Ms = 100, t => t.hours[47].skippedForLoad++,
    t => t.hours[1].comparisons = 4, t => t.unmapped++, t => t.duplicateOwners++,
    t => t.missingRows++, t => t.unexpectedRows++, t => t.deletedRowsRevived++,
    t => t.writeFenceVerified = false, t => t.reverseReplayVerified = false,
    t => t.restoreVerified = false, t => t.isolationVerified = false,
  ]) {
    const trial = candidate();
    change(trial);
    const result = cohortReview(trial, now);
    assert.equal(result.staffReview || result.customerReview || result.trafficAuthorized, false);
  }
  assert.throws(() => cohortReview({ ...candidate(), extra: "private" }, now));
  assert.equal(cohortReview(candidate(), now + 3600000).staffReview, false);
});

test("cap a prospective cohort at whole customers within five percent, never route traffic", () => {
  const now = 96 * 3600000;
  for (const delta of [{ staffTrialVerified: false }, { staffHours: 23 }, { requestedCustomers: 3 },
    { eligibleCustomers: 19, requestedCustomers: 1 }, { eligibleCustomers: 51 }]) {
    const result = cohortReview({ ...candidate(), ...delta }, now);
    assert.equal(result.staffReview, true);
    assert.equal(result.customerReview, false);
  }
  assert.deepEqual(cohortReview(candidate(), now), {
    holds: [], staffReview: true, customerReview: true, trafficPercent: 0, trafficAuthorized: false,
  });
});

test("an empty source never earns comparison hours or bypasses a migration hold", () => {
  const now = clock(12);
  const fixture = {
    observedAt: now, releaseMatches: true, catalog: "absent", visibleSaves: 0,
    restrictedRuntime: true, maintenanceSeparated: true, pendingGrants: 0, unresolvedKeys: 0,
    independentCustody: true, remoteFence: true, oneWriter: true, providerSubjectVerified: true,
    nominatedOperator: true, stopRehearsed: true, firstSaveProtocolApproved: true,
    completedCycles: 1, failedCycles: 0,
  };
  assert.deepEqual(firstSaveReview(sample(), fixture, now), {
    status: "REQUEST_REVIEW", holds: [], comparisonHours: 0,
    copyAuthorized: false, trafficAuthorized: false,
  });
  for (const delta of [
    ...Object.keys(fixture).filter(k => fixture[k] === true).map(k => ({ [k]: false })),
    { observedAt: now + 1 }, { observedAt: now - 300001 }, { visibleSaves: null },
    { visibleSaves: 1 }, { catalog: "unknown" }, { failedCycles: 1 }, { completedCycles: 0 },
    { pendingGrants: 1 }, { unresolvedKeys: 1 },
  ]) {
    const report = firstSaveReview(sample(), { ...fixture, ...delta }, now);
    assert.equal(report.status, "HOLD", JSON.stringify(delta));
  }
  const other = sample();
  other.atlas.metrics.buckets.at(-1).maxima[1] = 90;
  assert.ok(firstSaveReview(other, fixture, now).holds.includes("measured connection reserve exhausted or unknown"));
  assert.throws(() => firstSaveReview(sample(), { ...fixture, account: "private" }, now));
});
