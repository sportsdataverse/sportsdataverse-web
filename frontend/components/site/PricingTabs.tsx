import Link from "next/link";

/** /pricing's tabs and the product pages, all behind the `pricing` flag (lib/flags.ts). Server-safe. */
export const PRICING_TABS = [
  { href: "/pricing", label: "Plans" },
  { href: "/pricing/compare", label: "Compare plans" },
  { href: "/products/api", label: "Data API" },
  { href: "/products/data-packs", label: "Data packs" },
  { href: "/products/ai-kit", label: "AI kit" },
] as const;

export default function PricingTabs({ current }: { current: (typeof PRICING_TABS)[number]["href"] }) {
  return (
    <nav aria-label="Pricing and products" className="mt-8 flex flex-wrap gap-2 border-b border-border pb-2 text-sm">
      {PRICING_TABS.map((t) => (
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
