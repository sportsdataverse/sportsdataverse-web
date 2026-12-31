import { TIERS, type Tier, type TierName } from "./tiers.ts";

export const datasets = [
  "game_reports",
  "transfer_portal",
  "player_projections",
] as const;
export type Dataset = (typeof datasets)[number];

export type DisplayPlan = Omit<Tier, "name"> & {
  name: TierName | "scale";
  verified: boolean;
  included: Dataset[];
  available: Dataset[];
  projections: boolean;
  graphql: boolean;
  streams: number;
};

// Planning limits are also used for admin previews when the staged plan is absent.
export const scaleLimits = {
  priceUsd: 30,
  monthlyCalls: 300000,
  perMinute: 450,
  maxRows: 15000,
} as const;

export function scalePreview(env: Record<string, string | undefined>) {
  return (
    env.SDV_SCALE_TEST === "1" &&
    (env.VERCEL_ENV === "preview" ||
      (env.NODE_ENV === "development" && !env.VERCEL_ENV))
  );
}

const fallback: DisplayPlan[] = Object.values(TIERS).map((t) => ({
  verified: false,
  included: t.paidTables ? [...datasets] : [],
  available: [],
  ...t,
  projections: t.paidTables,
  graphql: t.live,
  streams: t.live ? (t.name === "team" ? 4 : 16) : 0,
}));
const positive = (n: unknown): n is number =>
  Number.isSafeInteger(n) && Number(n) > 0;
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

function datasetAccess(paid: boolean, features: string[], readable: unknown) {
  const included = paid ? datasets.filter((d) => features.includes(d)) : [];
  const available = strings(readable)
    ? included.filter((d) => readable.includes(d))
    : [];
  return { included, available };
}

/** A catalog cannot introduce a new product or change the amount agreed at checkout. */
export function catalog(raw: unknown, preview = false): DisplayPlan[] {
  if (!Array.isArray(raw)) return fallback;
  const plans: DisplayPlan[] = [];
  for (const t of fallback) {
    const matching = raw.filter((r) => r?.tier === t.name);
    const row = matching[0];
    if (
      matching.length !== 1 ||
      !strings(row.features) ||
      !row.features.includes("historical") ||
      row.label !== t.label ||
      !positive(row.quota) ||
      !positive(row.rate_per_min) ||
      !positive(row.max_keys) ||
      !(row.max_rows === null || positive(row.max_rows)) ||
      (t.priceFrom ? row.price_from_usd_month : row.price_usd_month) !==
        t.priceUsd
    )
      return fallback;
    const has = (feature: string) => row.features.includes(feature);
    plans.push({
      ...t,
      verified: true,
      monthlyCalls: row.quota,
      perMinute: row.rate_per_min,
      ...datasetAccess(t.paidTables, row.features, row.available_datasets),
      maxRows: row.max_rows,
      keys: row.max_keys,
      paidTables: t.paidTables && has("game_reports") && has("transfer_portal"),
      projections: t.paidTables && has("player_projections"),
      graphql: t.graphql && has("graphql"),
      bulkExport: t.bulkExport && has("bulk_export"),
      live: t.live && has("live") && has("live_feed"),
      streams:
        t.live && has("live_feed") && positive(row.max_streams)
          ? Math.min(row.max_streams, t.streams)
          : 0,
    });
  }
  const staged = raw.filter((r) => r?.tier === "scale");
  const scale = staged[0];
  if (
    preview &&
    staged.length === 1 &&
    scale.price_usd_month === scaleLimits.priceUsd &&
    scale.quota === scaleLimits.monthlyCalls &&
    scale.rate_per_min === scaleLimits.perMinute &&
    scale.max_rows === scaleLimits.maxRows &&
    scale.label === "Scale" &&
    scale.max_streams === 0 &&
    strings(scale.features) &&
    scale.max_keys === 1 &&
    [...datasets, "historical", "graphql", "bulk_export"].every((f) =>
      scale.features.includes(f),
    ) &&
    !scale.features.includes("live") &&
    !scale.features.includes("live_feed")
  ) {
    plans.splice(
      plans.findIndex((t) => t.name === "team"),
      0,
      {
        ...TIERS.pro,
        name: "scale",
        audience: "Higher-volume historical analysis",
        label: "Scale",
        ...datasetAccess(true, scale.features, scale.available_datasets),
        verified: true,
        priceUsd: scaleLimits.priceUsd,
        monthlyCalls: scale.quota,
        perMinute: scale.rate_per_min,
        maxRows: scale.max_rows,
        graphql: true,
        projections: true,
        streams: 0,
      },
    );
  }
  return plans;
}

export const verifiedCatalog = (rows: DisplayPlan[]) =>
  rows.length > 0 && rows.every((t) => t.verified);

export async function planCatalog() {
  try {
    const url = new URL(
      "/v1/plans?availability=true",
      process.env.SDV_DATA_API_URL ?? "https://data.sportsdataverse.org",
    );
    const res = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3500),
    });
    return catalog(res.ok ? await res.json() : null, scalePreview(process.env));
  } catch {
    return fallback;
  }
}
