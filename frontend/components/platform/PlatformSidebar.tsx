"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { cn } from "@lib/utils";
import { PLATFORM_NAV } from "./widgets";

export function isPlatformActive(pathname: string, href: string): boolean {
  return href === "/platform" ? pathname === "/platform" : pathname.startsWith(href);
}

/** Shared grouped nav list — used by the desktop sidebar and the mobile drawer. */
export function PlatformNavList({
  onNavigate,
  isAdmin = false,
  isStaff = false,
}: {
  onNavigate?: () => void;
  isAdmin?: boolean;
  isStaff?: boolean;
}) {
  const pathname = usePathname() ?? "";
  return (
    <nav className="flex-1 overflow-y-auto px-2 py-3">
      {PLATFORM_NAV.map((g, gi) => {
        const items = g.items.filter((i) => (!i.adminOnly || isAdmin) && (!i.staffOnly || isStaff));
        if (items.length === 0) return null;
        return (
        <div key={gi} className={cn(gi > 0 && "mt-5")}>
          {g.title ? (
            <p className="px-2 pb-1.5 font-display text-xs font-bold uppercase tracking-widest text-muted-foreground">
              {g.title}
            </p>
          ) : null}
          <ul className="space-y-0.5">
            {items.map((item) => {
              const Icon = item.icon;
              if (item.external) {
                return (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onNavigate}
                      className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <Icon className="size-4 shrink-0" />
                      {item.label}
                      <ExternalLink className="ml-auto size-3 opacity-60" />
                    </a>
                  </li>
                );
              }
              const active = isPlatformActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
                      active && "bg-secondary font-semibold text-foreground"
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", active && "text-score-ink")} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        );
      })}
    </nav>
  );
}

export default function PlatformSidebar({
  isAdmin = false,
  isStaff = false,
}: {
  isAdmin?: boolean;
  isStaff?: boolean;
}) {
  return (
    <aside className="sticky top-0 z-30 hidden h-dvh w-56 shrink-0 flex-col border-r border-border bg-card md:flex">
      <div className="flex h-12 items-center gap-2 border-b border-border px-4">
        <span className="font-script text-base leading-none text-primary">SDV</span>
        <span className="font-display text-sm font-bold uppercase tracking-wide">
          Platform
        </span>
      </div>
      <PlatformNavList isAdmin={isAdmin} isStaff={isStaff} />
      <div className="border-t border-border p-2">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to site
        </Link>
      </div>
    </aside>
  );
}
