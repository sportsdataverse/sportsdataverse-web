import assert from "node:assert/strict";
import test from "node:test";
import { restoreDrill } from "../lib/restoreDrill.ts";

const entry = { ordinal: 1, records: 0, indexes: 1 };
const copy = { ...entry, contentMatches: true, indexDefinitionsMatch: true,
  uniquenessMatches: true, expiryMatches: true, validatorsMatch: true };
const sample = { expected: 1, source: [entry], restored: [copy],
  compatibleVersions: true, writesFrozen: true, recoveryPointSeconds: 0,
  recoveryTargetSeconds: 0, elapsedSeconds: 60, timeTargetSeconds: 60, reverseSyncTested: true };

test("empty collections still require full policy parity", () => {
  assert.equal(restoreDrill(sample).status, "REVIEW");
  for (const flag of Object.keys(copy).filter(k => k.endsWith("Matches") || k.endsWith("Match"))) {
    const report = restoreDrill({ ...sample, restored: [{ ...copy, [flag]: false }] });
    assert.equal(report.status, "HOLD");
    assert.equal(report.matched, 0);
  }
  assert.deepEqual(restoreDrill({ ...sample, restored: [{ ...copy, records: 1, indexes: 2 }] })
    .discrepancies[0].issues, ["record count", "index count"]);
});

test("detect omissions on both sides and reject duplicate ordinals and raw data", () => {
  assert.deepEqual(restoreDrill({ ...sample, expected: 2 }).discrepancies,
    [{ ordinal: 2, issues: ["missing source", "missing restore"] }]);
  for (const change of [{ source: [entry, entry] }, { restored: [{ ...copy, ordinal: 2 }] },
    { source: [{ ...entry, payload: "private" }] }, { elapsedSeconds: -1 }]) {
    assert.throws(() => restoreDrill({ ...sample, ...change }));
  }
});

test("apply point and time targets separately from rollback and freeze checks", () => {
  const report = restoreDrill({ ...sample, elapsedSeconds: 61, recoveryPointSeconds: 2,
    compatibleVersions: false, reverseSyncTested: false, writesFrozen: false });
  assert.equal(report.holds.length, 5);
  assert.equal(report.timeMargin, -1);
  assert.equal(report.recoveryPointMargin, -2);
});
