/**
 * The Data API's sold tiers, as the site shows them: the one copy of these
 * numbers in sdv-web. /pricing reads it and /account reads it; nothing else
 * restates a limit or a price.
 *
 * Source of truth: sdv-db `python/src/sdv_db/api/tiers.py` (`TIERS`). Prices
 * are final (owner, 2026-12-05): monthly only, Commercial by contract from
 * $250. When a row changes there, change it here in the same breath;
 * test/tiers.test.ts pins the shape the owner decided.
 *
 * TODO(ACC-2026-0158): sdv-db serves no tier config, so this is a copy. Read the
 * names and limits from sdv-db once L4's role and capability matrix exposes them.
 */

export type TierName = "free" | "academic" | "plus" | "pro" | "team" | "commercial";

export type Tier = {
  name: TierName;
  label: string;
  /** USD a month; "from" for Commercial, which is priced by contract. */
  priceUsd: number;
  priceFrom?: boolean;
  monthlyCalls: number;
  perMinute: number;
  /** Most rows one read may return; null = the route's own cap. */
  maxRows: number | null;
  /** Active API keys one account may hold at once. */
  keys: number;
  live: boolean;
  bulkExport: boolean;
  redistribution: boolean;
};

export const TIERS: Record<TierName, Tier> = {
  free: { name: "free", label: "Free", priceUsd: 0, monthlyCalls: 1_000, perMinute: 30, maxRows: 1_000, keys: 1, live: false, bulkExport: false, redistribution: false },
  academic: { name: "academic", label: "Academic", priceUsd: 0, monthlyCalls: 3_000, perMinute: 30, maxRows: 1_000, keys: 1, live: false, bulkExport: false, redistribution: false },
  plus: { name: "plus", label: "Plus", priceUsd: 5, monthlyCalls: 30_000, perMinute: 120, maxRows: 5_000, keys: 1, live: true, bulkExport: false, redistribution: false },
  pro: { name: "pro", label: "Pro", priceUsd: 15, monthlyCalls: 150_000, perMinute: 300, maxRows: null, keys: 1, live: true, bulkExport: true, redistribution: false },
  team: { name: "team", label: "Team", priceUsd: 50, monthlyCalls: 500_000, perMinute: 600, maxRows: null, keys: 3, live: true, bulkExport: true, redistribution: false },
  commercial: { name: "commercial", label: "Commercial", priceUsd: 250, priceFrom: true, monthlyCalls: 500_000, perMinute: 1_200, maxRows: null, keys: 3, live: true, bulkExport: true, redistribution: true },
};

/** The cards on /pricing, in order. Academic is a note on Free, not a card. */
export const PRICING_CARDS: TierName[] = ["free", "plus", "pro", "team", "commercial"];

/** Tiers bought through checkout (Commercial is a contract). */
export const CHECKOUT_TIERS: TierName[] = ["plus", "pro", "team"];

/**
 * Data /pricing names as unsold: the API answers 403 for these on every tier,
 * free through commercial (sdv-db `DENIED_SCHEMAS` / `DENIED_TABLE_PREFIXES`).
 * A subset of that deny list: PFF and KenPom stay denied but go unnamed (owner,
 * 2026-12-05). Say "tables" until sdv-db also denies the odds columns inside
 * other tables (pbp spreads, schedule lines).
 */
export const NOT_SOLD = [
  "Sportsbook odds tables: game lines, player props, and prediction-market prices",
];

export const fmtCalls = (n: number) => n.toLocaleString("en-US");
