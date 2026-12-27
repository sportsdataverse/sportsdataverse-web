import { z } from "zod";
import { catalog } from "./planCatalog.ts";

const account = z.object({
  owner: z.string().min(1),
  tier: z.enum(["team", "commercial"]),
  metered: z.literal(true),
  features: z.array(z.string()),
  max_streams: z.number().int().nonnegative().optional(),
});

/** Stream access requires both live capabilities. Historical GraphQL alone
 * never grants access. Older usage responses omit the catalog's stream cap. */
export function liveCap(raw: unknown, owner: string): number {
  const result = account.safeParse(raw);
  if (!result.success || result.data.owner !== owner) return 0;
  const { features, tier, max_streams } = result.data;
  if (!features.includes("live") || !features.includes("live_feed")) return 0;
  const limit = catalog(null).find(row => row.name === tier)?.streams ?? 0;
  return Math.min(limit, max_streams ?? limit);
}
