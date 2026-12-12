import Link from "next/link";
import { isFlagOn } from "@lib/flagGate";
import type { FlagName } from "@lib/flags";
import { PRICING_TABS, visibleTabs, type PricingHref } from "@lib/pricingNav";

/** /pricing's tabs and the product pages. Each tab shows only when its own flag is on (lib/pricingNav.ts). Server only. */
export default async function PricingTabs({ current }: { current: PricingHref }) {
  // isFlagOn is cached per request, so a flag shared by several tabs is decided once.
  const on = new Map<FlagName, boolean>(await Promise.all(PRICING_TABS.map(async (t) => [t.flag, await isFlagOn(t.flag)] as const)));
  return (
    <nav aria-label="Pricing and products" className="mt-8 flex flex-wrap gap-2 border-b border-border pb-2 text-sm">
      {visibleTabs((f) => on.get(f) === true).map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.href === current ? "page" : undefined}
          className={
            t.href === current
              ? "rounded-md bg-muted px-3 py-1.5 font-semibold"
              : "rounded-md px-3 py-1.5 text-muted-foreground hover:text-foreground"
          }
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
