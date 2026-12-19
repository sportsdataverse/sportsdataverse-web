"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useSession, signIn, signOut } from "next-auth/react";
import { ChevronDown, Github, Menu, Moon, Sun, Terminal } from "lucide-react";
import { Button } from "@components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@components/ui/dropdown-menu";
import { cn } from "@lib/utils";

const LINKS = [
  { href: "/packages", label: "Packages" },
  { href: "/projects", label: "Projects" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About" },
  { href: "/stats", label: "Stats" },
  { href: "/status", label: "Status" },
];

/**
 * The reference material, grouped rather than added as flat links.
 * Snippets moves in here from the top level, and `/resources` — a page that
 * existed but was reachable from nothing in the nav — is surfaced alongside
 * it, so the bar gains two destinations without two more slots.
 */
const LEARN_LINKS = [
  {
    href: "/cheatsheets",
    label: "Cheat sheets",
    hint: "Printable one-pagers, every package",
  },
  { href: "/snippets", label: "Snippets", hint: "Short, copyable recipes" },
  { href: "/resources", label: "Resources", hint: "Friends, conferences, competitions" },
];

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- mount flag avoids a hydration mismatch on the theme icon
  useEffect(() => setMounted(true), []);
  if (!mounted) return <Button variant="ghost" size="icon" aria-label="Toggle theme" />;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

function MemberAction() {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  if (status === "loading") return null;
  // a customer (Google, email) account: member sign-in means nothing to them
  if (session && session.provider !== "github") {
    return (
      <>
        <Button asChild size="sm" variant="ghost" className="hidden sm:inline-flex">
          <Link href="/account" aria-current={pathname === "/account" ? "page" : undefined}>
            Account
          </Link>
        </Button>
        <Button size="sm" variant="outline" className="hidden sm:inline-flex" onClick={() => signOut({ callbackUrl: "/" })}>
          Sign out
        </Button>
      </>
    );
  }
  if (session?.isOrgMember) {
    return (
      <Button asChild size="sm" className="hidden gap-2 sm:inline-flex">
        <Link href="/platform">
          <Terminal className="size-3.5" /> Platform
        </Link>
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      variant="outline"
      className="hidden gap-2 sm:inline-flex"
      onClick={() => signIn("github", { callbackUrl: "/platform" })}
    >
      <Github className="size-3.5" /> Member sign in
    </Button>
  );
}

function LearnMenu({ pathname }: { pathname: string | null }) {
  const active = LEARN_LINKS.some((l) => pathname?.startsWith(l.href));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "relative flex items-center gap-1 rounded-md px-3 py-2 font-display text-[15px] font-semibold uppercase tracking-wide text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:ring-1 focus-visible:ring-ring",
          active &&
            "text-foreground after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-score"
        )}
      >
        Learn
        <ChevronDown className="size-3.5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {LEARN_LINKS.map((l) => (
          <DropdownMenuItem key={l.href} asChild>
            <Link href={l.href} className="flex cursor-pointer flex-col items-start gap-0.5">
              <span className="font-display text-sm font-semibold uppercase tracking-wide">
                {l.label}
              </span>
              <span className="text-xs text-muted-foreground">{l.hint}</span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function SiteNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const links = session?.isOrgMember ? [...LINKS, { href: "/pricing", label: "Pricing" }] : LINKS;
  const [menuOpen, setMenuOpen] = useState(false);
  // Back / forward changes the route without a tap inside the sheet.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- closing the menu on navigation is the effect
  useEffect(() => setMenuOpen(false), [pathname]);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="mr-2 flex items-baseline gap-2">
          <span className="font-script text-xl leading-none text-primary">
            SportsDataverse
          </span>
        </Link>
        {/* Flat links from lg: at md the six links + Learn + sign-in overran the
            bar (theme toggle pushed off-screen at 768px); tablets get the sheet. */}
        <nav className="hidden items-center lg:flex">
          {links.map((l) => {
            const active = pathname?.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative px-3 py-2 font-display text-[15px] font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground",
                  active &&
                    "text-foreground after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-score"
                )}
              >
                {l.label}
              </Link>
            );
          })}
          <LearnMenu pathname={pathname} />
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <MemberAction />
          <ThemeToggle />
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild className="lg:hidden">
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 overflow-y-auto p-6">
              <SheetTitle className="font-script text-xl text-primary">
                SportsDataverse
              </SheetTitle>
              {/* any tap in the list closes the sheet, including the link for the current page */}
              <nav className="mt-6 flex flex-col gap-1" onClick={() => setMenuOpen(false)}>
                {links.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className="rounded-md px-3 py-2.5 font-display text-lg font-semibold uppercase tracking-wide text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    {l.label}
                  </Link>
                ))}
                {/* Flattened rather than nested: a dropdown inside a slide-out
                    sheet costs an extra tap and hides its contents on the one
                    screen size where discovery matters most. */}
                <p className="mt-3 px-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                  Learn
                </p>
                {LEARN_LINKS.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className="rounded-md px-3 py-2.5 font-display text-lg font-semibold uppercase tracking-wide text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    {l.label}
                  </Link>
                ))}
                {session && session.provider !== "github" ? (
                  <>
                    <Link
                      href="/account"
                      aria-current={pathname === "/account" ? "page" : undefined}
                      className="mt-2 rounded-md px-3 py-2.5 font-display text-lg font-semibold uppercase tracking-wide text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      Account
                    </Link>
                    <button
                      onClick={() => signOut({ callbackUrl: "/" })}
                      className="mt-2 rounded-md border border-border px-3 py-2.5 text-center font-display text-lg font-semibold uppercase tracking-wide text-foreground"
                    >
                      Sign out
                    </button>
                  </>
                ) : session?.isOrgMember ? (
                  <Link
                    href="/platform"
                    className="mt-2 rounded-md bg-primary px-3 py-2.5 text-center font-display text-lg font-semibold uppercase tracking-wide text-primary-foreground"
                  >
                    Platform
                  </Link>
                ) : (
                  <button
                    onClick={() => signIn("github", { callbackUrl: "/platform" })}
                    className="mt-2 rounded-md border border-border px-3 py-2.5 text-center font-display text-lg font-semibold uppercase tracking-wide text-foreground"
                  >
                    Member sign in
                  </button>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
