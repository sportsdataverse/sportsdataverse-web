/**
 * The Data API's sold tiers, as the site shows them: the one copy of these
 * numbers in sdv-web. /pricing reads it and /account reads it; nothing else
 * restates a limit or a price.
 *
 * Source of truth: sdv-db `python/src/sdv_db/api/tiers.py` (`TIERS`). Prices
 * are final (owner, 2026-12-05): monthly only, Enterprise by contract from
 * $250. When a row changes there, change it here in the same breath;
 * test/tiers.test.ts pins the shape the owner decided.
 *
 * Labels (owner, 2026-12-11): Hobby, Developer, Live and Enterprise replaced
 * Plus, Pro, Team and Commercial. Only the labels changed: the tier keys
 * (`plus`, `pro`, `team`, `commercial`) are stored on accounts, in feature
 * flags and in Stripe lookup keys, and stay as they are. Live play-by-play is
 * sold on Live and Enterprise only, every plan holds one API key, and no plan
 * includes a right to redistribute the data (a separate license, quoted case
 * by case).
 *
 * TODO(ACC-2026-0158): sdv-db serves no tier config, so this is a copy. Read the
 * names and limits from sdv-db once L4's role and capability matrix exposes them.
 */

export type TierName = "free" | "academic" | "plus" | "pro" | "team" | "commercial";

export type Tier = {
  name: TierName;
  /** What people read. `name` is the stable key and never changes. */
  label: string;
  /** Who the plan is for, one line on its /pricing card. */
  audience: string;
  /** USD a month; "from" for Enterprise, which is priced by contract. */
  priceUsd: number;
  priceFrom?: boolean;
  monthlyCalls: number;
  perMinute: number;
  /** Most rows one read may return; null = the route's own cap. */
  maxRows: number | null;
  /** Active API keys one account may hold at once. */
  keys: number;
  /** nba.com game reports and the transfer portal tables (sdv-db PAID_TABLE_PREFIXES). */
  paidTables: boolean;
  /** Live play-by-play and the live feed. */
  live: boolean;
  bulkExport: boolean;
};

export const TIERS: Record<TierName, Tier> = {
  free: { name: "free", label: "Free", audience: "Trying it out", priceUsd: 0, monthlyCalls: 1_000, perMinute: 30, maxRows: 1_000, keys: 1, paidTables: false, live: false, bulkExport: false },
  academic: { name: "academic", label: "Academic", audience: "Research with a .edu or .ac.uk email", priceUsd: 0, monthlyCalls: 3_000, perMinute: 30, maxRows: 1_000, keys: 1, paidTables: false, live: false, bulkExport: false },
  plus: { name: "plus", label: "Hobby", audience: "Personal projects", priceUsd: 5, monthlyCalls: 30_000, perMinute: 120, maxRows: 5_000, keys: 1, paidTables: true, live: false, bulkExport: false },
  pro: { name: "pro", label: "Developer", audience: "Apps and models on historical data", priceUsd: 15, monthlyCalls: 150_000, perMinute: 300, maxRows: 10_000, keys: 1, paidTables: true, live: false, bulkExport: true },
  team: { name: "team", label: "Live", audience: "In-game products", priceUsd: 50, monthlyCalls: 500_000, perMinute: 600, maxRows: 20_000, keys: 1, paidTables: true, live: true, bulkExport: true },
  commercial: { name: "commercial", label: "Enterprise", audience: "Internal business use", priceUsd: 250, priceFrom: true, monthlyCalls: 500_000, perMinute: 1_200, maxRows: null, keys: 1, paidTables: true, live: true, bulkExport: true },
};

/** The cards on /pricing, in order. Academic is a note on Free, not a card. */
export const PRICING_CARDS: TierName[] = ["free", "plus", "pro", "team", "commercial"];

/** Tiers bought through checkout (Enterprise is a contract). */
export const CHECKOUT_TIERS: TierName[] = ["plus", "pro", "team"];

/** What Enterprise adds beyond Live's features, on its /pricing card. */
export const ENTERPRISE_TERMS = [
  "Business use: show values in your own products, no bulk redistribution",
  "SLA, invoicing and custom limits",
];

/**
 * The leagues with live play-by-play: the ones sdv-db's live writers run
 * (docs/api-tiers.md "Live play-by-play"; football, then basketball in
 * sdv-db #431). Every live line on /pricing and /pricing/compare is built from this;
 * /products/api says "football and basketball", so change it too for another sport.
 */
export const LIVE_LEAGUES = ["NFL", "FBS college football", "NBA", "WNBA", "Division I men's and women's basketball"] as const;

/** Labels joined for prose: "Hobby, Developer and Live". */
export const labelList = (names: TierName[]) => {
  const labels = names.map((n) => TIERS[n].label);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}` : labels.join("");
};

/**
 * Data /pricing names as unsold: the API answers 403 for these on every tier,
 * Free through Enterprise (sdv-db `DENIED_SCHEMAS` / `DENIED_TABLE_PREFIXES`).
 * A subset of that deny list: PFF and KenPom stay denied but go unnamed (owner,
 * 2026-12-05). Say "tables" until sdv-db also denies the odds columns inside
 * other tables (pbp spreads, schedule lines).
 */
export const NOT_SOLD = [
  "Sportsbook odds tables: game lines, player props, and prediction-market prices",
];

export const fmtCalls = (n: number) => n.toLocaleString("en-US");
