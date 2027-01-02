import { readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { restoreDrill } from "../lib/restoreDrill.ts";

const controls = z.strictObject({
  isolatedTarget: z.boolean(),
  scopedCredentials: z.boolean(),
  encryptionVerified: z.boolean(),
  authorizationParity: z.boolean(),
  deletionReplayed: z.boolean(),
  monitoringTested: z.boolean(),
  independentReview: z.boolean(),
  temporaryCopiesTracked: z.boolean(),
});
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const receipts = z.strictObject({
  acknowledged: count, matched: count, missing: count, changed: count,
  unexpected: count, pending: count, duplicates: count,
});
// Operator ordinals refer to people in one restricted roster across both
// steps. The archive and its decryption material need independent retrieval.
const custody = z.strictObject({
  capturedBy: count.positive(), restoredBy: count.positive(),
  separateStorage: z.boolean(), originalAccountDisabled: z.boolean(),
  originalMachineUnavailable: z.boolean(), separateKeyAccess: z.boolean(),
  alteredCopyRejected: z.boolean(),
});
const schema = z.strictObject({ drill: z.unknown(), controls, custody: custody.optional(), receipts: receipts.optional() });

export function migrationCheck(input) {
  const { drill, controls: checks, custody: handoff, receipts: evidence } = schema.parse(input);
  const report = restoreDrill(drill);
  // An operator may choose a shorter deadline, but cannot relax the agreed
  // limits in a submitted report. A zero-second interval alone proves no parity.
  const holds = [...report.holds];
  if (drill.recoveryTargetSeconds !== 0 || drill.timeTargetSeconds > 900)
    holds.push("Recovery targets exceed the approved limits");
  if (!evidence || !evidence.acknowledged || evidence.matched !== evidence.acknowledged ||
      evidence.missing || evidence.changed || evidence.unexpected || evidence.pending || evidence.duplicates)
    holds.push("Acknowledged changes unverified or unreconciled");
  if (!handoff || handoff.capturedBy === handoff.restoredBy || !handoff.separateStorage ||
      !handoff.originalAccountDisabled || !handoff.originalMachineUnavailable ||
      !handoff.separateKeyAccess || !handoff.alteredCopyRejected)
    holds.push("Independent restore handoff unverified");
  const missing = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return {
    ...report, holds, missing,
    status: holds.length || missing.length ? "HOLD" : "REVIEW",
    cutoverAuthorized: false,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file = process.argv[2];
    const info = statSync(file);
    if (process.argv.length !== 3 || !info.isFile() || info.size > 1048576) throw new Error();
    const report = migrationCheck(JSON.parse(readFileSync(file, "utf8")));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "HOLD" ? 1 : 0;
  } catch {
    console.error("Expected one aggregate rehearsal JSON file. See migration-check.md.");
    process.exitCode = 2;
  }
}
