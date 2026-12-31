import { z } from "zod";
import { evidenceUrl } from "./pilotReadiness.ts";
import { scaleLimits } from "./planCatalog.ts";
import { TIERS } from "./tiers.ts";
import { evidenceAccess } from "./workspaceEvidence.ts";

const status = z.int().min(100).max(599);
const bundle = z.strictObject({
  plan: z.enum(["pro", "scale", "team"]),
  environment: z.enum(["staging", "simulation"]),
  reason: z.enum(["monthly", "minute", "unknown"]),
  used: z.int().nonnegative(),
  quota: z.int().positive(),
  observed: status,
  replayed: status,
  evidence: evidenceUrl.optional(),
});

// A local counter replay can check an operator's two observations, never supply them.
export function quotaReplay(input: unknown) {
  const b = bundle.parse(input);
  const expected = b.plan === "scale" ? scaleLimits.monthlyCalls : TIERS[b.plan].monthlyCalls;
  const access = (used: number) => evidenceAccess({
    owner: "fixture", tier: b.plan, metered: true, quota: b.quota, used,
  }, "fixture");
  const local = access(b.used);
  const reasons = [
    b.environment !== "staging" && "Requires staging results",
    b.reason !== "monthly" && "Not a monthly quota denial",
    b.quota !== expected && "Plan allowance differs",
    local !== "exhausted" && "Monthly allowance remains",
    b.observed !== 429 && "Original response was not 429",
    b.replayed !== 429 && "Replay response was not 429",
    !b.evidence && "Missing evidence link",
  ].filter(Boolean);
  return {
    plan: b.plan, expected, remaining: Math.max(0, b.quota - b.used),
    over: Math.max(0, b.used - b.quota), local,
    boundary: { lastAvailable: access(b.quota - 1), atQuota: access(b.quota) },
    reasons,
    support: reasons.length ? null : {
      evidence: b.evidence, redacted: true, quota: b.quota, used: b.used,
      observed: b.observed, replayed: b.replayed,
    },
  };
}
