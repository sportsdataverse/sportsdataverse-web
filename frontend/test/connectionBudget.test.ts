import test from "node:test";
import assert from "node:assert/strict";
import { compareBudgets } from "../scripts/connection-budget.mjs";

const web = { clients: 5, overlappingClients: 3 };
const other = { clients: 0, overlappingClients: 0, monitoring: 2, pool: 1 };
const input = { production: web, preview: web, api: other, worker: other,
  members: 3, minutes: 60, limit: 120, warning: 100, reserve: 1 };

test("mitigations are alternatives, never a change to the baseline decision", () => {
  const report = compareBudgets(input);
  assert.equal(report.status, "HOLD");
  assert.equal(report.measured, false);
  assert.deepEqual(report.scenarios.map(row => row.savedPerMember), [48, 42, 56, 80]);
  assert.equal(report.perMember, 113);
  assert.equal(report.scenarios[3].warningMargin, 67);
});

test("keep tighter caps and omit impossible isolation for preview-only input", () => {
  const report = compareBudgets({ ...input, production: other,
    preview: { ...web, pool: 1, overlappingClients: 8 } });
  assert.deepEqual(report.scenarios.map(row => row.savedPerMember), [0, 15]);
});
