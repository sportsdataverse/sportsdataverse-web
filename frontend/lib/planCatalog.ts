import { TIERS, type Tier, type TierName } from "./tiers.ts";

export type DisplayPlan = Omit<Tier, "name"> & {
  name: TierName | "scale";
  projections: boolean;
  graphql: boolean;
  streams: number;
};

export function scalePreview(env: Record<string, string | undefined>) {
  return env.SDV_SCALE_TEST === "1" && (env.VERCEL_ENV === "preview" || env.NODE_ENV === "development" && !env.VERCEL_ENV);
}

const fallback = Object.values(TIERS).map((t) => ({
  ...t, projections: t.paidTables, graphql: t.live, streams: t.live ? t.name === "team" ? 4 : 16 : 0,
}));
const positive = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) > 0;

/** A catalog cannot introduce a new product or change the amount agreed at checkout. */
export function catalog(raw: unknown, preview = false): DisplayPlan[] {
  if (!Array.isArray(raw)) return fallback;
  const plans: DisplayPlan[] = [];
  for (const t of fallback) {
    const row = raw.find((r) => r?.tier === t.name);
    if (!row || !Array.isArray(row.features) || typeof row.label !== "string" || !row.label ||
        !positive(row.quota) || !positive(row.rate_per_min) || !positive(row.max_keys) ||
        !(row.max_rows === null || positive(row.max_rows)) ||
        (t.priceFrom ? row.price_from_usd_month : row.price_usd_month) !== t.priceUsd) return fallback;
    const has = (feature: string) => row.features.includes(feature);
    plans.push({
      ...t, label: row.label, monthlyCalls: row.quota, perMinute: row.rate_per_min,
      maxRows: row.max_rows, keys: row.max_keys, paidTables: has("game_reports") && has("transfer_portal"),
      projections: has("player_projections"), graphql: has("graphql"), bulkExport: has("bulk_export"),
      live: has("live") && has("live_feed"), streams: has("live_feed") && positive(row.max_streams) ? row.max_streams : 0,
    });
  }
  const scale = raw.find((r) => r?.tier === "scale");
  if (preview && scale?.price_usd_month === 30 && scale.quota === 300000 && scale.rate_per_min === 450 &&
      scale.max_rows === 15000 && Array.isArray(scale.features) && scale.features.includes("graphql") &&
      scale.max_keys === 1 && ["game_reports", "player_projections", "transfer_portal", "bulk_export"].every(f => scale.features.includes(f)) && !scale.features.includes("live") && !scale.features.includes("live_feed")) {
    plans.splice(plans.findIndex((t) => t.name === "team"), 0, {
      ...TIERS.pro, name: "scale", audience: "Historical GraphQL and higher volume", label: "Scale",
      priceUsd: 30, monthlyCalls: scale.quota, perMinute: scale.rate_per_min, maxRows: scale.max_rows,
      graphql: true, projections: true, streams: 0,
    });
  }
  return plans;
}

export const verifiedCatalog=(rows:DisplayPlan[])=>rows!==fallback;

export async function planCatalog() {
  try {
    const url = new URL("/v1/plans", process.env.SDV_DATA_API_URL ?? "https://data.sportsdataverse.org");
    const res = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500) });
    return catalog(res.ok ? await res.json() : null, scalePreview(process.env));
  } catch {
    return fallback;
  }
}
