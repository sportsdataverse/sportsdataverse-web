"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@lib/utils";

const TABS = [
  { href: "/platform/admin", label: "Overview" },
  { href: "/platform/admin/visibility", label: "Preview flags" },
  { href: "/platform/admin/traffic", label: "Traffic" },
  { href: "/platform/admin/keys", label: "Keys" },
  { href: "/platform/admin/errors", label: "Errors" },
  { href: "/platform/admin/site", label: "Site" },
  { href: "/platform/admin/ops", label: "Ops" },
  { href: "/platform/admin/stickers", label: "Stickers" },
  { href: "/platform/admin/community", label: "Community" },
  { href: "/platform/admin/access", label: "Plan access" },
  { href: "/platform/admin/onboarding", label: "Onboarding test" },
];

/** The pill row over a section's pages. The first tab is the section's root: it is
 *  active wherever no other tab is (the staff account page hangs off it). */
export default function AdminTabs({ tabs = TABS }: { tabs?: { href: string; label: string }[] }) {
  const root = tabs[0].href;
  const pathname = usePathname() ?? root;
  const elsewhere = tabs.slice(1).some((t) => pathname.startsWith(t.href));
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {tabs.map((t) => {
        const active = t.href === root ? !elsewhere : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              "rounded-full px-3 py-1 font-inter text-sm font-medium transition-colors",
              active ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary hover:bg-primary/20"
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
