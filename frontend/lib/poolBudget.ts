import { z } from "zod";
import { mongoPoolOptions } from "./mongoPoolOptions.ts";

const count = z.number().int().min(0).max(1_000_000);
const group = z.strictObject({
  clients: count,
  overlappingClients: count,
  pool: count.min(1),
  monitoring: count,
});
const web = group.extend({
  pool: count.min(1).max(20).default(mongoPoolOptions("").maxPoolSize),
  monitoring: z.literal(2).default(2),
});
const roles = ["production", "preview", "api", "worker"] as const;
const budgetSchema = z.strictObject({
  minutes: count.min(1).max(1440),
  members: count.min(1).max(50),
  limit: count.min(1),
  warning: count.min(1),
  reserve: count,
  production: web,
  preview: web,
  api: group,
  worker: group,
}).refine(s => s.warning <= s.limit && s.reserve <= s.limit &&
  roles.some(role => s[role].clients + s[role].overlappingClients > 0));

export function poolBudget(input: unknown) {
  const result = budgetSchema.safeParse(input);
  if (!result.success) throw new Error("Invalid connection assumptions");
  const data = result.data;
  const contributions = roles.map(role => {
    const { clients, overlappingClients, pool, monitoring } = data[role];
    const peak = clients + overlappingClients;
    const perClient = pool + monitoring;
    return {
      role, pool, perClient, clients, peak,
      steady: clients * perClient,
      overlap: overlappingClients * perClient,
      perMember: peak * perClient,
      monitorsAcrossMembers: peak * monitoring * data.members,
    };
  });
  const steady = contributions.reduce((sum, row) => sum + row.steady, data.reserve);
  const overlap = contributions.reduce((sum, row) => sum + row.overlap, 0);
  const perMember = steady + overlap;
  const largest = Math.max(...contributions.map(c => c.perMember));
  const warningMargin = data.warning - perMember;
  const limitMargin = data.limit - perMember;
  return {
    minutes: data.minutes, members: data.members, reserve: data.reserve,
    steady, overlap, perMember, warningMargin, limitMargin,
    largestRoles: contributions.filter(c => c.perMember === largest).map(c => c.role),
    contributions: contributions.map(row => ({
      ...row,
      additionalClientsBelowWarning: Math.max(0, Math.floor((warningMargin - 1) / row.perClient)),
    })),
    status: warningMargin > 0 ? "REVIEW" : "HOLD",
    reason: limitMargin <= 0 ? "Limit reached" : warningMargin <= 0 ? "Warning reached" : null,
  };
}
