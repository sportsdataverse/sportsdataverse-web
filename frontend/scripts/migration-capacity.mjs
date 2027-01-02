// Offline rehearsal only. No reader, writer, credentials or rollout hooks.
import { z } from "zod";
import { atlasReview } from "./migration-review.mjs";

const natural = z.number().int().nonnegative();
const pressure = z.strictObject({
  measuredAt: natural, queueDepth: natural, servingP95Ms: natural,
  maxServingP95Ms: natural.positive(), pendingWrites: natural,
  sourceRowUpperBytes: natural.positive(), pageByteLimit: natural.positive(),
  socketsPerMember: natural.positive(), requestedRows: natural.positive(),
});

// Re-evaluate before EVERY simulated batch. Reserve headroom even if the old
// pools look idle. Check the measured and modeled limits independently.
export function batchPlan(atlas, input, now = Date.now()) {
  const p = pressure.parse(input);
  const { holds, observedHeadroom, projectedHeadroom } = atlasReview(atlas, now);
  const observed = Math.min(...(observedHeadroom ?? [0])) - atlas.budget.reserve;
  const minimum = Math.min(projectedHeadroom, observed);
  const rowLimit = Math.min(100, p.requestedRows, Math.floor(p.pageByteLimit / p.sourceRowUpperBytes));
  if (!Number.isSafeInteger(now) || p.measuredAt > now || now - p.measuredAt > 5000) holds.push("stale pressure");
  if (p.queueDepth || p.pendingWrites) holds.push("customer backlog");
  if (p.servingP95Ms >= p.maxServingP95Ms) holds.push("latency budget");
  if (minimum <= p.socketsPerMember) holds.push("connection reserve");
  if (!rowLimit) holds.push("oversized row");
  return { holds, rows: holds.length ? 0 : rowLimit, copyAuthorized: false };
}

const bucket = z.strictObject({
  hour: natural, comparisons: natural.positive(), mismatches: natural,
  failures: natural, skippedForLoad: natural, p95Ms: natural,
});
const trial = z.strictObject({
  windowEndHour: natural, limitMs: natural.positive(), minimumPerHour: natural.positive(),
  hours: z.array(bucket).length(48), verifiedOwners: natural.positive(), unmapped: natural,
  duplicateOwners: natural, missingRows: natural, unexpectedRows: natural, deletedRowsRevived: natural,
  writeFenceVerified: z.boolean(), reverseReplayVerified: z.boolean(),
  isolationVerified: z.boolean(), restoreVerified: z.boolean(),
  staffTrialVerified: z.boolean(), staffHours: natural,
  eligibleCustomers: natural, requestedCustomers: natural,
});

// This grades evidence and estimates a maximum cohort, never selects people.
export function cohortReview(input, now = Date.now()) {
  const t = trial.parse(input);
  const holds = [];
  if (!Number.isSafeInteger(now) || Math.floor(now / 3600000) !== t.windowEndHour ||
      t.hours.some((b, i) => b.hour !== t.windowEndHour - 48 + i)) holds.push("incomplete window");
  if (t.hours.some(b => b.mismatches || b.failures || b.skippedForLoad ||
      b.p95Ms >= t.limitMs || b.comparisons < t.minimumPerHour)) holds.push("shadow evidence");
  if (t.unmapped || t.duplicateOwners || t.missingRows || t.unexpectedRows || t.deletedRowsRevived)
    holds.push("data parity");
  if (!(t.writeFenceVerified && t.reverseReplayVerified && t.restoreVerified && t.isolationVerified))
    holds.push("rollback or isolation");
  const staffReview = !holds.length;
  // A tiny set may have no whole customer below the 5 percent cap.
  const ceiling = Math.floor(t.eligibleCustomers / 20);
  if (!t.staffTrialVerified || t.staffHours < 24) holds.push("staff observation");
  if (t.eligibleCustomers > t.verifiedOwners || !t.requestedCustomers ||
      t.requestedCustomers > ceiling) holds.push("cohort size");
  return { holds, staffReview, customerReview: !holds.length, trafficPercent: 0, trafficAuthorized: false };
}
