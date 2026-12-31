import { z } from "zod";
import { evidenceAccess } from "./workspaceEvidence.ts";
import { startCheckout, updateCheckout, type SandboxPlan } from "./checkoutRehearsal.ts";

// Offline only. Result links are references for the reviewer. Nothing here
// fetches evidence, opens sign-up, changes a plan or issues an invitation.
export const evidenceUrl = z.string().max(160).regex(
  /^https:\/\/github\.com\/(?:saiemgilani\/ClaudeCowork|sportsdataverse\/(?:sportsdataverse-(?:web|api|db)|sdv-(?:api|db)))\/(?:issues\/[1-9]\d{0,9}|pull\/[1-9]\d{0,9}|actions\/runs\/[1-9]\d{0,15}|commit\/[0-9a-f]{40})$/,
);
export const gateIds = ["capacity", "freshness", "rights", "persistence", "usage", "support", "payment"] as const;
type GateId = typeof gateIds[number];
type Result = { id: GateId; passed: boolean; evidence: string[]; reason: string };
export type PilotReport = {
  scope: { audience: string; plans: string[]; datasets: string[] };
  gates: Result[];
  pauseInvitations: boolean;
  stopConditions: string[];
};

const plan = z.enum(["plus", "pro", "scale", "team"]);
const dataset = z.enum(["nba-team-stats", "nba-schedule", "nba-rosters", "mbb-rosters", "live-nba"]);
const time = z.iso.datetime({ precision: 0 });
const count = z.int().nonnegative();
const evidence = evidenceUrl.optional();
const distinct = (values: string[]) => new Set(values).size === values.length;
const observations = z.strictObject({
  scope: z.strictObject({
    audience: z.enum(["internal", "invite-only"]),
    plans: z.array(plan).min(1).max(4).refine(distinct),
    datasets: z.array(dataset).min(1).max(5).refine(distinct),
  }),
  capacity: z.strictObject({
    evidence, lastSample: time, intervalSeconds: z.int().min(1).max(900), belowThresholdSeconds: count,
    threshold: z.int().positive(), limit: z.int().positive(), servers: z.int().min(1).max(100),
    peakByServer: z.array(count).min(1).max(100), pilotRequests: count, missingBuckets: count,
    comparableTraffic: z.boolean(),
  }).optional(),
  freshness: z.array(z.strictObject({
    evidence, dataset, updatedAt: time, windowMinutes: z.int().min(1).max(525600),
  })).max(5).optional(),
  rights: z.array(z.strictObject({
    evidence, dataset, mode: z.enum(["historical", "live"]), approved: z.boolean(),
  })).max(5).optional(),
  persistence: z.strictObject({
    evidence, environment: z.enum(["staging", "simulation"]), signedInAt: time, returnedAt: time,
    sameAccount: z.boolean(), authenticated: z.boolean(),
  }).optional(),
  usage: z.strictObject({
    evidence, metered: count, independentlyCounted: count, independentSource: z.enum(["client", "gateway", "meter"]),
    sameWindow: z.boolean(),
  }).optional(),
  support: z.strictObject({
    evidence, redacted: z.boolean(), quota: z.int().positive(), used: count,
    observed: z.int().min(100).max(599), replayed: z.int().min(100).max(599),
  }).optional(),
  payment: z.array(z.strictObject({
    evidence, plan, environment: z.enum(["sandbox", "simulation"]), failedAt: time, paidAt: time,
    entitledAfterFailure: z.boolean(), entitledAfterSuccess: z.boolean(), membershipChanges: count,
  })).max(4).optional(),
});

function syntheticRetry(tier: SandboxPlan) {
  const failed = updateCheckout(updateCheckout(startCheckout(tier), "submit"), "failed");
  const retry = updateCheckout(updateCheckout(failed, "submit"), "return");
  const paid = updateCheckout(retry, "paid");
  return failed.phase === "failed" && !failed.entitled && !retry.entitled &&
    paid.entitled && paid.membershipChanges === 1 && paid.sessions === 2;
}

const stop = {
  capacity: "Pause for missing or stale Atlas samples, unmatched traffic, or a server reaching its warning threshold.",
  freshness: "Pause if any proposed dataset exceeds its update window or has no dated release.",
  rights: "Pause for missing rights, a mismatched output type, or live access below Team.",
  persistence: "Pause if a staging account cannot return authenticated on the next UTC day.",
  usage: "Pause for any discrepancy against an independent usage count in the same window.",
  support: "Pause if a redacted quota bundle does not reproduce the rejection.",
  payment: "Pause if any paid plan grants early access or fails sandbox recovery.",
} satisfies Record<GateId, string>;

export function pilotReadiness(input: unknown, now = Date.now()): PilotReport {
  const parsed = observations.safeParse(input);
  if (!parsed.success || !Number.isSafeInteger(now)) throw Error("Invalid pilot evidence. Use only aggregate fields and approved result links.");
  const { scope, capacity: c, freshness = [], rights = [], persistence: p, usage: u, support: s, payment = [] } = parsed.data;
  const gates: Result[] = [];
  function add(id: GateId, checks: { evidence?: string }[], ok: boolean, note: string) {
    const links = checks.flatMap(row => row.evidence ? [row.evidence] : []);
    const linked = checks.length > 0 && links.length === checks.length;
    const passed = linked && ok;
    gates.push({ id, passed, evidence: links,
      reason: [linked ? "" : "Missing result link.", note, passed ? "" : stop[id]].filter(Boolean).join(" ") });
  }

  // Use the same minimum duration and recency rule as scripts/atlas-recovery.mjs.
  const age = c ? now - Date.parse(c.lastSample) : Infinity;
  const peak = c ? Math.max(...c.peakByServer) : 0;
  add("capacity", c ? [c] : [], !!c && age >= 0 && age <= c.intervalSeconds * 2000 &&
    c.belowThresholdSeconds >= 1800 && !c.missingBuckets && c.servers === c.peakByServer.length &&
    c.pilotRequests > 0 && c.comparableTraffic && c.threshold <= c.limit && peak < c.threshold,
    c ? "Peak " + peak + " of " + c.limit + " connections. Headroom to warning " + (c.threshold - peak) + "." : "");

  // Exactly one observation per proposed output. An unreviewed extra source,
  // a duplicate row, or an empty list cannot stand in for a missing observation.
  const complete = (rows: { dataset: string }[]) => rows.length === scope.datasets.length &&
    scope.datasets.every(id => rows.filter(r => r.dataset === id).length === 1);
  const fresh = freshness.filter(row => {
    const elapsed = now - Date.parse(row.updatedAt);
    return elapsed >= 0 && elapsed <= row.windowMinutes * 60000;
  });
  add("freshness", freshness, complete(freshness) && fresh.length === freshness.length,
    "Within window " + fresh.length + " of " + scope.datasets.length + " proposed datasets.");
  const approved = rights.filter(row => row.approved && row.evidence &&
    (row.dataset === "live-nba" ? row.mode === "live" && scope.plans.every(tier => tier === "team") : row.mode === "historical"));
  add("rights", rights, complete(rights) && approved.length === rights.length,
    "Reviewed for this scope " + (complete(rights) ? approved.map(row => row.dataset).join(", ") || "none" : "incomplete list") + ".");

  const day = 86400000;
  add("persistence", p ? [p] : [], !!p && p.environment === "staging" && p.sameAccount && p.authenticated &&
    Date.parse(p.returnedAt) <= now &&
    Math.floor(Date.parse(p.returnedAt) / day) === Math.floor(Date.parse(p.signedInAt) / day) + 1,
    "Requires a staging return on the following UTC day.");
  add("usage", u ? [u] : [], !!u && u.sameWindow && u.independentSource !== "meter" &&
    u.independentlyCounted > 0 && u.metered === u.independentlyCounted,
    u ? "Metered minus independent calls " + (u.metered - u.independentlyCounted) + "." : "");
  // Replay only the two counters against the workspace allowance check,
  // isolated from any actual account, request logs, or entitlement writes.
  const replay = s?.redacted && evidenceAccess({
    owner: "fixture", tier: "pro", metered: true, used: s.used, quota: s.quota,
  }, "fixture");
  add("support", s ? [s] : [], !!s && replay === "exhausted" && s.observed === 429 && s.replayed === 429,
    "Offline allowance replay " + (replay || "unavailable") + ". Both linked responses must be HTTP 429.");
  const local = scope.plans.every(syntheticRetry);
  add("payment", payment, local && payment.length === scope.plans.length &&
    scope.plans.every(tier => payment.filter(r => r.plan === tier).length === 1) &&
    payment.every(row => row.environment === "sandbox" && Date.parse(row.failedAt) < Date.parse(row.paidAt) &&
      Date.parse(row.paidAt) <= now && !row.entitledAfterFailure && row.entitledAfterSuccess && row.membershipChanges === 1),
    "Local retry simulation " + (local ? "passed" : "failed") + ". Separate sandbox results are required per plan.");

  return {
    scope, gates, pauseInvitations: gates.some(gate => !gate.passed),
    stopConditions: ["Pause when any critical result link is absent. Review all linked evidence before any decision.", ...Object.values(stop)],
  };
}
