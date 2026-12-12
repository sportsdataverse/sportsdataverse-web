import type { FlagName } from "./flags.ts";

/**
 * Which flag (lib/flags.ts) gates each /pricing tab and /products page. `pricing` is the Data API's
 * pages; `packs` is the data packs and the AI kit (owner, 2026-12-11), so the API can launch without
 * showing pack prices. A tab shows only when its own flag is on, so no page links to one that 404s.
 * No JSX or session reads here, so test/pricingNav.test.ts loads it under node --test.
 */
export const PRICING_TABS = [
  { href: "/pricing", label: "Plans", flag: "pricing" },
  { href: "/pricing/compare", label: "Compare plans", flag: "pricing" },
  { href: "/products/api", label: "Data API", flag: "pricing" },
  { href: "/products/data-packs", label: "Data packs", flag: "packs" },
  { href: "/products/ai-kit", label: "AI kit", flag: "packs" },
] as const satisfies readonly { href: string; label: string; flag: FlagName }[];

export type PricingHref = (typeof PRICING_TABS)[number]["href"];

/** The flag each /products/<slug> page checks before it renders. */
export const PRODUCT_FLAG = { api: "pricing", "data-packs": "packs", "ai-kit": "packs" } as const satisfies Record<string, FlagName>;

/** The tabs whose flag is on. PricingTabs passes lib/flagGate.ts `isFlagOn`, cached per request. */
export async function visibleTabs(isOn: (flag: FlagName) => Promise<boolean>) {
  const on = new Map<FlagName, boolean>(await Promise.all(PRICING_TABS.map(async (t) => [t.flag, await isOn(t.flag)] as const)));
  return PRICING_TABS.filter((t) => on.get(t.flag) === true);
}
