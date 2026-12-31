import { test } from "node:test";
import assert from "node:assert/strict";
import { poolBudget } from "../lib/poolBudget.ts";

const other = { clients: 0, overlappingClients: 0, pool: 10, monitoring: 2 };
const input = {
  minutes: 30, members: 3, warning: 400, limit: 500, reserve: 20,
  production: { clients: 40, overlappingClients: 5 },
  preview: { clients: 5, overlappingClients: 0 },
  api: { ...other, clients: 2 }, worker: other,
};

test("compare the busiest member to its own limits, even in a rollout", () => {
  const report = poolBudget(input);
  assert.equal(report.steady, 359);
  assert.equal(report.overlap, 35);
  assert.equal(report.perMember, 394);
  assert.deepEqual(report.largestRoles, ["production"]);
  assert.equal(report.contributions[0].monitorsAcrossMembers, 270);
  assert.equal(report.warningMargin, 6);
  assert.equal(report.limitMargin, 106);
  assert.equal(report.status, "REVIEW");
  assert.equal(report.contributions[0].additionalClientsBelowWarning, 0);
  assert.equal(poolBudget({ ...input, warning: 402 }).contributions[0].additionalClientsBelowWarning, 1);
});

test("equality holds at either boundary, ties and deficits remain visible", () => {
  assert.equal(poolBudget({ ...input, warning: 394 }).reason, "Warning reached");
  const result = poolBudget({ ...input, preview: input.production });
  assert.equal(result.reason, "Limit reached");
  assert.equal(result.limitMargin, -174);
  assert.deepEqual(result.largestRoles, ["production", "preview"]);
});

test("reject malformed, unbounded, unknown or identifying input", () => {
  for (const changes of [
    { api: undefined }, { members: 0 }, { warning: 501 }, { minutes: 0 },
    { reserve: 0.5 }, { url: "redacted" }, { worker: { ...other, host: "redacted" } },
    ...[{ pool: 0 }, { pool: 21 }, { monitoring: 1 }, { clients: -1 }].map(change =>
      ({ production: { ...input.production, ...change } })),
    { api: other, production: other, preview: other },
  ]) assert.throws(() => poolBudget({ ...input, ...changes }), /^Error: Invalid connection assumptions$/);
});
