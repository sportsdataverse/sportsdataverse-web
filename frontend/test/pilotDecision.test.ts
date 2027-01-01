import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { pilotDecision } from "../lib/pilotDecision.ts";
import { syntheticPilot } from "./fixtures/syntheticPilot.ts";

const now = Date.parse("2026-11-10T10:00:00Z");
const evidence = (n: number) => "https://github.com/sportsdataverse/sportsdataverse-web/issues/99999999" + n;
const working = "a".repeat(40), candidate = "b".repeat(40);

function receipt() {
  return {
    pilot: syntheticPilot(now), owner: "example-reviewer", changedAt: "2026-11-05T12:00:00Z",
    assignments: [{ gate: "canary", owner: "example-operator" }],
    services: [{ service: "web", candidate, working, evidence: evidence(1) }],
    rollback: {
      environment: "staging", startedAt: "2026-11-10T09:40:00Z", finishedAt: "2026-11-10T09:42:00Z",
      revisions: [{ service: "web", from: candidate, to: working }],
      seats: [{ plan: "scale", sameAccount: true, reauthenticated: true,
        before: ["historical", "export", "graphql"], after: ["graphql", "historical", "export"] }], evidence: evidence(2),
    },
    canary: { target: "public", probes: [{ at: "2026-11-10T09:42:12Z", status: 200, contentMatched: true }], evidence: evidence(3) },
    acceptedRisks: [{ owner: "example-operator", risk: evidence(4), mitigation: evidence(5), reviewOn: "2026-11-20" }],
  };
}
function signed() {
  const input = receipt();
  const { fingerprint } = pilotDecision(input, now);
  return { ...input, approval: { fingerprint, reviewer: "example-reviewer", approvedAt: "2026-11-10T10:00:00Z", evidence: evidence(6) } };
}

test("recorded checks can recommend a scope for owner review without authorizing any release", () => {
  const result = pilotDecision(signed(), now);
  assert.equal(result.decision, "OWNER_REVIEW");
  assert.deepEqual(result.recommendedScope, result.proposedScope);
  assert.equal(result.secondsToRecovery, 132);
  assert.equal(result.carryForward.length, 0);
  assert.deepEqual([result.releaseAuthorized, result.invitationsAuthorized, result.deliveryAuthorized], [false, false, false]);
  assert.notEqual(result.drafts.customer, result.drafts.internal);
  assert.doesNotMatch(result.drafts.customer, /github|reviewer|operator|scale/i);
});

test("stale approval, lost entitlements, wrong revision and unsuccessful canaries block recommendation", () => {
  const sample = signed();
  const seat = sample.rollback.seats[0], probe = sample.canary.probes[0];
  const changes = [
    { changedAt: "2026-11-10T09:41:00Z" },
    { approval: { ...sample.approval, approvedAt: "2026-11-02T00:00:00Z" } },
    { rollback: { ...sample.rollback, seats: [{ ...seat, after: ["historical"] }] } },
    { rollback: { ...sample.rollback, seats: [{ ...seat, plan: "team" }] } },
    { canary: { ...sample.canary, probes: [{ ...probe, contentMatched: false }] } },
    { canary: { ...sample.canary, probes: [{ ...probe, at: "2026-11-10T09:01:00Z" }] } },
    { canary: { ...sample.canary, probes: [{ ...probe, at: "2026-11-10T10:01:00Z" }] } },
    { acceptedRisks: [{ ...sample.acceptedRisks[0], reviewOn: "2026-11-10" }] },
    { services: [{ ...sample.services[0], working: "c".repeat(40) }] },
  ];
  for (const patch of changes) {
    const input = { ...sample, ...patch };
    const result = pilotDecision(input, now);
    assert.equal(result.approvalState, "stale");
    assert.equal(result.recommendedScope, null);
    assert.equal(result.decision, "HOLD");
    if (patch.rollback || patch.canary || patch.services) assert.equal(result.secondsToRecovery, null);
    if (patch.acceptedRisks) assert.ok(result.carryForward.find(x => x.key === "pilot/risks"));
  }
});

test("carry-forward entries use stable, unique keys and retire resolved checks", () => {
  const sample = { ...receipt(), canary: undefined };
  const first = pilotDecision(sample, now);
  assert.deepEqual(first.carryForward.map(x => [x.key, x.owner]),
    [["pilot/canary", "example-operator"], ["pilot/approval", "example-reviewer"]]);
  assert.deepEqual(pilotDecision(sample, now).carryForward, first.carryForward);
  assert.deepEqual(pilotDecision(receipt(), now).carryForward.map(x => x.key), ["pilot/approval"]);
  assert.equal(pilotDecision({ ...signed(), pilot: { scope: sample.pilot.scope } }, now).recommendedScope, null);
});

test("duplicate services, production rehearsals, unsafe evidence and arbitrary fields fail closed", () => {
  const s = receipt();
  for (const patch of [
    { services: [...s.services, ...s.services] },
    { assignments: [...s.assignments, ...s.assignments] },
    { acceptedRisks: [...s.acceptedRisks, ...s.acceptedRisks] },
    { rollback: { ...s.rollback, environment: "production" } },
    { rollback: { ...s.rollback, revisions: [] } },
    { acceptedRisks: [{ ...s.acceptedRisks[0], mitigation: "https://example.org/?private=1" }] },
    { notes: "Never copy arbitrary fields" },
  ]) assert.throws(() => pilotDecision({ ...s, ...patch }, now));
});

test("offline CLI emits a hold for the pending example and suppresses parser details", () => {
  const cli = (path: string) => spawnSync(process.execPath,
    ["--no-warnings", "--experimental-strip-types", "scripts/pilot-decision.mjs", path], { encoding: "utf8" });
  const pending = cli("docs/pilot-pending.json");
  assert.equal(pending.status, 1);
  assert.equal(JSON.parse(pending.stdout).recommendedScope, null);
  const invalid = cli("docs/pilot-decision.md");
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, "");
  assert.doesNotMatch(invalid.stderr, /SyntaxError|Unexpected token|file:\/\/|stack/);
});

test("rehearse each proposed tier independently, even when the union of grants is unchanged", () => {
  const sample = signed();
  const exact = (plan: string, ...before: string[]) => ({
    plan, sameAccount: true, reauthenticated: true, before, after: [...before].reverse(),
  });
  const seats = [
    exact("plus", "historical"), exact("pro", "historical", "export"),
    exact("scale", "historical", "export", "graphql"), exact("team", "historical", "export", "graphql", "live"),
  ];
  sample.pilot.scope.plans = seats.map(s => s.plan);
  function verified(rows: typeof seats) {
    sample.rollback.seats = rows;
    const result = pilotDecision(sample, now);
    assert.equal(result.approvalState, "stale");
    return result.checks.find(c => c.id === "rollback")?.passed;
  }
  assert.equal(verified(seats), true);
  assert.equal(verified(seats.slice(1)), false);
  for (const change of [{ sameAccount: false }, { reauthenticated: false }, { plan: "team" },
    { after: seats[3].after }, { before: seats[3].before, after: seats[3].after }]) {
    assert.equal(verified(seats.map((s, i) => i === 2 ? { ...s, ...change } : s)), false);
  }
  const swapped = seats.map((s, i) => ({ ...s, after: seats[3 - i].after }));
  assert.equal(verified(swapped), false);
});

test("the first public 200 matching content sets recovery time and the last observation bounds approval", () => {
  const s = signed();
  const probe = s.canary.probes[0];
  s.canary.probes = [
    { ...probe, at: "2026-11-10T09:42:01Z", status: 503 },
    { ...probe, at: "2026-11-10T09:42:04Z", contentMatched: false },
    probe, { ...probe, at: "2026-11-10T10:00:00Z" },
  ];
  assert.equal(pilotDecision(s, now).secondsToRecovery, 132);
  s.approval.fingerprint = pilotDecision(s, now).fingerprint;
  s.approval.approvedAt = "2026-11-10T09:59:59Z";
  assert.equal(pilotDecision(s, now).approvalState, "stale");
  const last = s.canary.probes.at(-1)!;
  last.contentMatched = false;
  const regressed = pilotDecision(s, now);
  assert.equal(regressed.secondsToRecovery, 132);
  assert.ok(regressed.carryForward.some(x => x.key === "pilot/canary"));
  last.contentMatched = true;
  s.canary.target = "simulation";
  assert.equal(pilotDecision(s, now).secondsToRecovery, null);
  s.canary.target = "public";
  s.canary.probes.reverse();
  assert.equal(pilotDecision(s, now).secondsToRecovery, null);
});

test("risk links cannot double as mitigations and dated observations must precede approval", () => {
  const s = signed();
  s.pilot.capacity.lastSample = "2026-11-10T09:59:59Z";
  s.approval.approvedAt = "2026-11-10T09:59:58Z";
  s.approval.fingerprint = pilotDecision(s, now).fingerprint;
  assert.equal(pilotDecision(s, now).approvalState, "stale");
  s.acceptedRisks.push({ ...s.acceptedRisks[0], risk: evidence(5), mitigation: evidence(7) });
  assert.ok(pilotDecision(s, now).carryForward.some(x => x.key === "pilot/risks"));
});
