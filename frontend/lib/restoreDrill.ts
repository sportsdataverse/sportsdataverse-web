import { z } from "zod";

const seconds = z.number().int().min(0).max(31_536_000);
const ordinal = z.number().int().min(1).max(1000);
// Ordinals reference a private inventory. Keep names, digests and records out of the report.
const entry = z.strictObject({
  ordinal,
  records: z.number().int().nonnegative(),
  indexes: z.number().int().min(1).max(1000),
});
const drill = z.strictObject({
  expected: ordinal,
  source: z.array(entry).max(1000),
  restored: z.array(entry.extend({
    contentMatches: z.boolean(),
    indexDefinitionsMatch: z.boolean(),
    uniquenessMatches: z.boolean(),
    expiryMatches: z.boolean(),
    validatorsMatch: z.boolean(),
  })).max(1000),
  compatibleVersions: z.boolean(),
  writesFrozen: z.boolean(),
  recoveryPointSeconds: seconds,
  recoveryTargetSeconds: seconds,
  elapsedSeconds: seconds,
  timeTargetSeconds: seconds.min(1),
  reverseSyncTested: z.boolean(),
});

export function restoreDrill(input: unknown) {
  const parsed = drill.safeParse(input);
  if (!parsed.success) throw new Error("Invalid restore drill");
  const d = parsed.data;
  function inventory<T extends { ordinal: number }>(rows: T[]) {
    const map = new Map(rows.map(row => [row.ordinal, row]));
    if (map.size !== rows.length || rows.some(row => row.ordinal > d.expected)) {
      throw new Error("Invalid inventory");
    }
    return map;
  }
  const source = inventory(d.source);
  const restored = inventory(d.restored);
  const discrepancies: { ordinal: number; issues: string[] }[] = [];
  for (let id = 1; id <= d.expected; id++) {
    const before = source.get(id);
    const after = restored.get(id);
    const issues: string[] = [];
    if (!before) issues.push("missing source");
    if (!after) issues.push("missing restore");
    if (before && after) {
      if (before.records !== after.records) issues.push("record count");
      if (!after.contentMatches) issues.push("content");
      if (before.indexes !== after.indexes) issues.push("index count");
      if (!after.indexDefinitionsMatch) issues.push("index definitions");
      if (!after.uniquenessMatches) issues.push("uniqueness");
      if (!after.expiryMatches) issues.push("expiry");
      if (!after.validatorsMatch) issues.push("validators");
    }
    if (issues.length) discrepancies.push({ ordinal: id, issues });
  }
  const holds = [
    discrepancies.length > 0 && "Inventory mismatch",
    !d.compatibleVersions && "Compatibility unconfirmed",
    !d.writesFrozen && "Writes were not frozen",
    d.recoveryPointSeconds > d.recoveryTargetSeconds && "Recovery point outside target",
    d.elapsedSeconds > d.timeTargetSeconds && "Recovery took too long",
    !d.reverseSyncTested && "Reverse synchronization untested",
  ].filter((reason): reason is string => typeof reason === "string");
  return {
    status: holds.length ? "HOLD" : "REVIEW", holds, discrepancies,
    matched: d.expected - discrepancies.length, expected: d.expected,
    recoveryPointMargin: d.recoveryTargetSeconds - d.recoveryPointSeconds,
    timeMargin: d.timeTargetSeconds - d.elapsedSeconds,
  };
}
