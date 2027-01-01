import { test } from "node:test";
import assert from "node:assert/strict";
import { gateIds, pilotReadiness } from "../lib/pilotReadiness.ts";
import { syntheticPilot } from "./fixtures/syntheticPilot.ts";

const now = Date.parse("2026-05-10T15:00:00Z");
const fixture = syntheticPilot(now);
function check(id: string, change: object) {
  const report = pilotReadiness({ ...fixture, ...change }, now);
  const result = report.gates.find(g => g.id === id)!;
  if (!result.passed) assert.ok(report.pauseInvitations);
  return result;
}

test("all seven checks require result links, even with passing synthetic measurements", () => {
  const report = pilotReadiness(fixture, now);
  assert.equal(report.pauseInvitations, false);
  assert.deepEqual(report.gates.map(g => g.id), gateIds);
  assert.ok(report.gates.every(g => g.passed && g.evidence.length === 1));
  assert.equal(report.stopConditions.length, gateIds.length + 1);
  const absent = pilotReadiness({ scope: fixture.scope }, now);
  assert.ok(absent.pauseInvitations && absent.gates.every(g => !g.passed));
  for (const id of gateIds) {
    const raw = fixture[id];
    const stripped = Array.isArray(raw) ? [{ ...raw[0], evidence: undefined }] : { ...raw, evidence: undefined };
    assert.equal(check(id, { [id]: stripped }).passed, false);
  }
});

test("strict inputs reject credentials, queries, extra account data, duplicate scope and unknown products", () => {
  for (const evidence of [
    "https://github.com@elsewhere.invalid/org/issues/1", "https://other.invalid/1", "relative/path",
    fixture.support.evidence + "?token=private", fixture.support.evidence + "#private",
  ]) {
    assert.throws(() => check("support", { support: { ...fixture.support, evidence } }), /^Error: Invalid pilot evidence/);
  }
  assert.throws(() => check("support", { support: { ...fixture.support, email: "private" } }), /^Error: Invalid pilot evidence/);
  for (const plans of [[], ["pro", "pro"], ["unknown"]]) {
    assert.throws(() => check("rights", { scope: { ...fixture.scope, plans } }));
  }
});

test("per-server headroom requires complete recent measurements at comparable pilot load", () => {
  assert.match(check("capacity", {}).reason, /Headroom to warning 16/);
  for (const patch of [
    { peakByServer: [30, 80] }, { servers: 1 }, { pilotRequests: 0 }, { missingBuckets: 1 },
    { comparableTraffic: false }, { belowThresholdSeconds: 1799 }, { threshold: 101 },
    { lastSample: "2026-05-10T14:49:59Z" }, { lastSample: "2026-05-10T15:00:01Z" },
  ]) assert.equal(check("capacity", { capacity: { ...fixture.capacity, ...patch } }).passed, false);
});

test("each source requires one timely update and one explicit grant with compatible plans", () => {
  const source = fixture.freshness[0];
  assert.ok(check("freshness", { freshness: [{ ...source, windowMinutes: 120 }] }).passed);
  for (const freshness of [[], [source, source], [{ ...source, windowMinutes: 119 }], [{ ...source, dataset: "nba-schedule" }]]) {
    assert.equal(check("freshness", { freshness }).passed, false);
  }
  const grant = fixture.rights[0];
  assert.equal(check("rights", { rights: [{ ...grant, approved: false }] }).passed, false);
  assert.equal(check("rights", { rights: [{ ...grant, mode: "live" }] }).passed, false);
  const rights = [{ ...grant, dataset: "live-nba", mode: "live" }];
  for (const plans of [["team"], ["team", "scale"], ["scale"]]) {
    const scope = { ...fixture.scope, plans, datasets: ["live-nba"] };
    assert.equal(check("rights", { scope, rights }).passed, plans.join() === "team");
  }
});

test("staging requires an authenticated next-day return to the same account and independent metering", () => {
  for (const patch of [
    { sameAccount: false }, { authenticated: false }, { environment: "simulation" },
    { returnedAt: fixture.persistence.signedInAt }, { returnedAt: fixture.capacity.lastSample },
  ]) assert.equal(check("persistence", { persistence: { ...fixture.persistence, ...patch } }).passed, false);
  for (const patch of [{ independentSource: "meter" }, { sameWindow: false }, { metered: 9 }, { independentlyCounted: 0, metered: 0 }]) {
    assert.equal(check("usage", { usage: { ...fixture.usage, ...patch } }).passed, false);
  }
});

test("a redacted support bundle must exhaust quota and reproduce HTTP 429", () => {
  assert.match(check("support", {}).reason, /exhausted/);
  for (const patch of [{ redacted: false }, { used: 99 }, { observed: 200 }, { replayed: 500 }]) {
    assert.equal(check("support", { support: { ...fixture.support, ...patch } }).passed, false);
  }
});

test("a local retry simulation never substitutes for a linked failure and subsequent sandbox success", () => {
  assert.match(check("payment", { payment: [] }).reason, /simulation passed/);
  const sample = fixture.payment[0];
  for (const patch of [
    { environment: "simulation" }, { paidAt: sample.failedAt }, { paidAt: "2026-05-10T15:01:00Z" },
    { entitledAfterFailure: true }, { entitledAfterSuccess: false }, { membershipChanges: 2 }, { plan: "team" },
  ]) assert.equal(check("payment", { payment: [{ ...sample, ...patch }] }).passed, false);
  const scope = { ...fixture.scope, plans: ["team", "scale"] };
  assert.equal(check("payment", { scope }).passed, false);
  assert.ok(check("payment", { scope, payment: [sample, { ...sample, plan: "team" }] }).passed);
});

test("a fresh observation cannot narrow requested history or commercial permissions", () => {
  const row = fixture.freshness[0];
  const grant = fixture.rights[0];
  for (const years of [undefined, [2025], [2024, 2026]]) {
    const sample = { freshness: [{ ...row, populatedSeasons: years }],
      rights: [{ ...grant, approvedSeasons: years }] };
    assert.equal(check("freshness", sample).passed, false);
    assert.equal(check("rights", sample).passed, false);
  }
  for (const seasons of [undefined, [], [...fixture.scope.seasons, ...fixture.scope.seasons]]) {
    const scope = { ...fixture.scope, seasons };
    assert.equal(check("freshness", { scope }).passed, false);
    assert.equal(check("rights", { scope }).passed, false);
  }
  assert.throws(() => check("freshness", { freshness: [{ ...row, populatedSeasons: [2024, 2024] }] }));
});

test("support replay identifies only one exhausted dimension within plan limits", () => {
  const minute = { ...fixture.support, quota: 300000, limit: "minute", rpm: 1 };
  assert.ok(check("support", { support: minute }).passed);
  for (const patch of [{ tier: "team" }, { quota: 300001 }, { rpm: 451, minuteUsed: 451 },
    { quota: 100 }, { minuteUsed: 0 }, { limit: "monthly" }]) {
    assert.equal(check("support", { support: { ...minute, ...patch } }).passed, false);
  }
  assert.equal(check("support", { usage: { ...fixture.usage, independentlyCounted: 99 } }).passed, false);
});

test("Scale requires a signed-in receipt for the successful retry and a later failed upgrade", () => {
  const row = fixture.payment[0];
  for (const patch of [{ signedIn: false }, { unchangedLimits: false }, { retainedPlan: "team" },
    { termsAcceptedAt: row.failedAt }, { termsAcceptedAt: row.upgrade.declinedAt },
    { declinedAt: row.paidAt }, { declinedAt: "2026-05-11T12:00:00Z" }]) {
    const payment = [{ ...row, upgrade: { ...row.upgrade, ...patch } }];
    assert.equal(check("payment", { payment }).passed, false);
  }
  assert.equal(check("payment", { payment: [{ ...row, upgrade: undefined }] }).passed, false);
});

test("a simulated midnight crossing never qualifies as an observed return", () => {
  const dates = { signedInAt: "2026-05-09T23:59:59Z", returnedAt: "2026-05-10T00:00:00Z" };
  const persistence = { ...fixture.persistence, ...dates };
  assert.ok(check("persistence", { persistence }).passed);
  assert.equal(check("persistence", { persistence: { ...persistence, environment: "simulation" } }).passed, false);
});
