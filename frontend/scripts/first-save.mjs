// Offline decision support only. Accept redacted counts, never identities or connection details.
import { z } from "zod";
import { review } from "./migration-review.mjs";

const count = z.number().int().nonnegative();
const flag = z.boolean();
const evidence = z.strictObject({
  observedAt: count, releaseMatches: flag, catalog: z.enum(["absent", "present", "unknown"]),
  visibleSaves: count.nullable(), restrictedRuntime: flag, maintenanceSeparated: flag,
  pendingGrants: count, unresolvedKeys: count, independentCustody: flag,
  remoteFence: flag, oneWriter: flag, providerSubjectVerified: flag,
  nominatedOperator: flag, stopRehearsed: flag, firstSaveProtocolApproved: flag,
  // Sum complete synthetic cycles only. A cycle includes owner-scoped save, read and erasure.
  completedCycles: count, failedCycles: count,
});

export function firstSaveReview(migration, input, now = Date.now()) {
  const e = evidence.parse(input);
  const { holds } = review(migration, now);
  if (!Number.isSafeInteger(now) || e.observedAt > now || now - e.observedAt > 300000 ||
      !e.releaseMatches || e.catalog === "unknown" || e.visibleSaves !== 0)
    holds.push("repeat source inventory or qualify a historical import");
  if (!e.restrictedRuntime || !e.maintenanceSeparated) holds.push("runtime privileges");
  if (e.pendingGrants || e.unresolvedKeys) holds.push("grant and key review");
  if (!e.independentCustody) holds.push("independent recovery");
  if (!e.remoteFence || !e.oneWriter) holds.push("hosted failover");
  if (!e.providerSubjectVerified) holds.push("provider enrollment");
  if (!e.nominatedOperator || !e.stopRehearsed) holds.push("stop authority");
  if (!e.firstSaveProtocolApproved || !e.completedCycles || e.failedCycles)
    holds.push("first-save protocol");
  return {
    status: holds.length ? "HOLD" : "REQUEST_REVIEW", holds,
    comparisonHours: 0, copyAuthorized: false, trafficAuthorized: false,
  };
}
