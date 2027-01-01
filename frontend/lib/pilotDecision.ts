import { createHash } from "node:crypto";
import { z } from "zod";
import { evidenceUrl, gateIds, pilotReadiness } from "./pilotReadiness.ts";

const gate = z.enum([...gateIds, "revisions", "rollback", "canary", "risks", "approval"]);
const person = z.string().regex(/^[a-zA-Z][a-zA-Z0-9-]{0,38}$/);
const time = z.iso.datetime({ precision: 0 });
const sha = z.string().regex(/^[a-f0-9]{40}$/);
const service = z.enum(["web", "api", "db"]);
const services = z.array(z.strictObject({
  service, candidate: sha.optional(), working: sha.optional(), evidence: evidenceUrl.optional(),
})).min(1).max(3);
const access = z.array(z.enum(["historical", "graphql", "live", "export"]))
  .min(1).max(4).refine(unique);
const seat = z.strictObject({
  plan: z.enum(["plus", "pro", "scale", "team"]),
  sameAccount: z.boolean(), reauthenticated: z.boolean(), before: access, after: access,
});
const expected = {
  plus: ["historical"], pro: ["historical", "export"],
  scale: ["historical", "export", "graphql"], team: ["historical", "export", "graphql", "live"],
} as const;

const packet = z.strictObject({
  pilot: z.unknown(),
  owner: person,
  assignments: z.array(z.strictObject({ gate, owner: person })).max(gate.options.length).default([]),
  changedAt: time,
  services,
  rollback: z.strictObject({
    environment: z.literal("staging"), startedAt: time, finishedAt: time,
    revisions: z.array(z.strictObject({ service, from: sha, to: sha })).min(1).max(3),
    seats: z.array(seat).min(1).max(4), evidence: evidenceUrl,
  }).optional(),
  canary: z.strictObject({
    target: z.enum(["public", "simulation"]), evidence: evidenceUrl,
    probes: z.array(z.strictObject({
      at: time, status: z.int().min(100).max(599).nullable(), contentMatched: z.boolean(),
    })).min(1).max(300),
  }).optional(),
  // An explicit empty list records a review with no accepted risks.
  acceptedRisks: z.array(z.strictObject({
    risk: evidenceUrl, mitigation: evidenceUrl, owner: person, reviewOn: z.iso.date(),
  })).max(32).optional(),
  approval: z.strictObject({
    reviewer: person, approvedAt: time, fingerprint: z.string().regex(/^[a-f0-9]{64}$/), evidence: evidenceUrl,
  }).optional(),
});

function unique(values: string[]) {
  return new Set(values).size === values.length;
}

/** Offline assessment of operator-supplied receipts. This has no launch or messaging controls. */
export function pilotDecision(input: unknown, now = Date.now()) {
  const data = packet.parse(input);
  const { changedAt, services, assignments, rollback, canary, acceptedRisks, approval } = data;
  const changed = Date.parse(changedAt);
  if (!Number.isFinite(now) || changed > now || !unique(services.map(s => s.service)) ||
      !unique(assignments.map(a => a.gate)) || !unique((acceptedRisks ?? []).map(r => r.risk))) {
    throw Error("Invalid change time or duplicate decision records");
  }
  const pilot = pilotReadiness(data.pilot, now);
  const ownerFor = (id: string) => assignments.find(a => a.gate === id)?.owner ?? data.owner;
  const checks: {id: string; passed: boolean; reason: string; evidence: string[]; owner: string}[] = pilot.gates.map(g => ({ ...g, owner: ownerFor(g.id) }));
  function check(id: z.infer<typeof gate>, passed: boolean, reason: string, evidence: string[]) {
    checks.push({ id, owner: ownerFor(id), passed, reason: passed ? "Receipt recorded" : reason, evidence });
  }

  const revisionsReady = services.every(s => s.candidate && s.working && s.working !== s.candidate && s.evidence);
  check("revisions", revisionsReady, "Supply a distinct last working revision and linked result for every affected service.",
    services.flatMap(s => s.evidence ? [s.evidence] : []));

  const rehearsed = !!rollback && revisionsReady &&
    changed <= Date.parse(rollback.startedAt) && rollback.startedAt < rollback.finishedAt &&
    Date.parse(rollback.finishedAt) <= now && rollback.revisions.length === services.length &&
    services.every(s => rollback.revisions.some(r =>
      r.service === s.service && r.from === s.candidate && r.to === s.working)) &&
    rollback.seats.length === pilot.scope.plans.length && unique(rollback.seats.map(s => s.plan)) &&
    rollback.seats.every(s => pilot.scope.plans.includes(s.plan) && s.sameAccount && s.reauthenticated &&
      s.before.length === expected[s.plan].length && expected[s.plan].every(e => s.before.includes(e)) &&
      s.after.length === s.before.length && s.before.every(e => s.after.includes(e)));
  check("rollback", rehearsed, "Verify all service revisions and reauthenticate the same seat per plan with unchanged access.",
    rollback ? [rollback.evidence] : []);

  const ordered = canary && rollback && canary.probes.every((probe, i, probes) =>
    probe.at >= rollback.finishedAt && Date.parse(probe.at) <= now && (!i || probes[i - 1].at < probe.at));
  const recovered = rehearsed && ordered && canary.target === "public" ?
    canary.probes.find(p => p.status === 200 && p.contentMatched) : undefined;
  const secondsToRecovery = recovered && rollback ? (Date.parse(recovered.at) - Date.parse(rollback.startedAt)) / 1000 : null;
  const latest = canary?.probes.at(-1);
  check("canary", !!recovered && latest?.status === 200 && latest.contentMatched, "Supply chronological public probes with matching content on the last attempt.",
    canary ? [canary.evidence] : []);

  const today = new Date(now).toISOString().slice(0, 10);
  const reviewed = !!acceptedRisks && acceptedRisks.every(r => r.reviewOn > today && !acceptedRisks.some(other => other.risk === r.mitigation));
  check("risks", reviewed, "Review residual risks and link each to a distinct mitigation with a future review date.",
    (acceptedRisks ?? []).flatMap(r => [r.risk, r.mitigation]));

  // Bind the review to this exact scope and receipt set, excluding the approval itself.
  const fingerprint = createHash("sha256").update(JSON.stringify({
    observations: data.pilot, pilot, changedAt, services, assignments, owner: data.owner, rollback, canary, acceptedRisks,
  })).digest("hex");
  const lastEvidence = Math.max(changed, pilot.latestObservation ?? changed,
    rollback ? Date.parse(rollback.finishedAt) : changed,
    ...(canary?.probes ?? []).map(p => Date.parse(p.at)));
  const approvalState = !approval ? "missing" : Date.parse(approval.approvedAt) > now ? "future" :
    Date.parse(approval.approvedAt) < lastEvidence || approval.fingerprint !== fingerprint ? "stale" : "current";
  check("approval", approvalState === "current", "Obtain a current review for this exact packet.",
    approval ? [approval.evidence] : []);

  const carryForward = checks.filter(c => !c.passed).map(({ id, owner, reason }) => ({
    key: "pilot/" + id, owner, reason,
  }));
  const hold = pilot.pauseInvitations || carryForward.length > 0;
  return {
    asOf: new Date(now).toISOString(), fingerprint, changedAt, decision: hold ? "HOLD" : "OWNER_REVIEW",
    proposedScope: pilot.scope, recommendedScope: hold ? null : pilot.scope,
    stopConditions: pilot.stopConditions, checks, carryForward,
    approvalState, approval, services, rollback, canary, secondsToRecovery, acceptedRisks,
    releaseAuthorized: false, invitationsAuthorized: false, deliveryAuthorized: false,
    drafts: {
      internal: hold ? "Hold invitations. Review the open checks with their owners before reassessment."
        : "Evidence checks passed. Request a separate release decision before any changes.",
      customer: "We are reviewing readiness for a limited pilot. No action is needed and your access remains unchanged.",
    },
  };
}
