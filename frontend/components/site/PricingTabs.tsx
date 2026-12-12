import Link from "next/link";
import { isFlagOn } from "@lib/flagGate";
import { visibleTabs, type PricingHref } from "@lib/pricingNav";

/** /pricing's tabs and the product pages. Each tab shows only when its own flag is on (lib/pricingNav.ts). Server only. */
export default async function PricingTabs({ current }: { current: PricingHref }) {
  const tabs = await visibleTabs(isFlagOn);
  return (
    <nav aria-label="Pricing and products" className="mt-8 flex flex-wrap gap-2 border-b border-border pb-2 text-sm">
      {tabs.map((t) => (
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
