"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useSession, signIn, signOut } from "next-auth/react";
import { ChevronDown, Menu, Moon, Sun, Terminal, X } from "lucide-react";
import { LuGithub } from "react-icons/lu";
import { clsx } from "clsx";
import { buttonVariants } from "@components/ui/buttonVariants";

const iconButton = buttonVariants({ variant: "ghost", size: "icon" });
const memberButton = buttonVariants({ variant: "outline", size: "sm" });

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
  { href: "/data/catalog", label: "Dataset catalog", hint: "Public samples and field definitions" },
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
  if (!mounted) return <button type="button" className={iconButton} aria-label="Toggle theme" />;
  return (
    <button
      type="button"
      className={iconButton}
      aria-label="Toggle theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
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
        <Link
          className={buttonVariants({ variant: "ghost", size: "sm" })}
          href="/account"
          aria-current={pathname === "/account" ? "page" : undefined}
        >
          Account
        </Link>
        <button type="button" className={memberButton} onClick={() => signOut({ callbackUrl: "/" })}>
          Sign out
        </button>
      </>
    );
  }
  if (session?.isOrgMember) {
    return (
      <Link href="/platform" className={buttonVariants({ size: "sm" })}>
        <Terminal className="size-3.5" /> Platform
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={memberButton}
      onClick={() => signIn("github", { callbackUrl: "/platform" })}
    >
      <LuGithub className="size-3.5" /> Member sign in
    </button>
  );
}

function LearnMenu({ pathname }: { pathname: string | null }) {
  const active = LEARN_LINKS.some((l) => pathname?.startsWith(l.href));
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = menu.current;
    if (!el) return;
    el.open = false;
    const dismiss = (event: Event) => {
      if (el.open && event.target instanceof Node && !el.contains(event.target)) el.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [pathname]);

  return (
    <details
      ref={menu}
      className="relative"
      onKeyDown={(event) => {
        const el = event.currentTarget;
        if (event.key === "Escape" && el.open) {
          el.open = false;
          el.querySelector("summary")?.focus();
        }
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        el.open = true;
        const links = Array.from(el.querySelectorAll("a"));
        const index = links.findIndex((link) => link === event.target);
        const next = event.key === "ArrowDown" ? index + 1 : index <= 0 ? links.length - 1 : index - 1;
        links[next % links.length]?.focus();
      }}
    >
      <summary
        className={clsx(
          "relative flex cursor-pointer list-none items-center gap-1 rounded-md px-3 py-2 font-headline text-[15px] font-bold uppercase tracking-wide outline-none transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:ring-1 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
          active
            ? "text-foreground after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-score"
            : "text-muted-foreground"
        )}
      >
        Learn
        <ChevronDown className="size-3.5" aria-hidden />
      </summary>
      <div className="absolute right-0 top-full mt-1 w-64 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
        {LEARN_LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            onClick={() => menu.current?.removeAttribute("open")}
            className="flex flex-col gap-0.5 rounded-sm px-2 py-1.5 hover:bg-secondary focus-visible:bg-secondary"
          >
            <span className="font-headline text-sm font-bold uppercase tracking-wide">{l.label}</span>
            <span className="text-xs text-muted-foreground">{l.hint}</span>
          </Link>
        ))}
      </div>
    </details>
  );
}

/**
 * `pricing`: link /pricing for everyone (SDV_FLAG_PRICING=on). Until then only org members
 * see the link. The server passes it, since the flag's variable never reaches the browser.
 */
export default function SiteNav({ pricing }: { pricing: boolean }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  // Public data tools have their own routes and downloads. Avoid fetching the
  // homepage and every primary destination while the reader is working.
  const prefetch = pathname?.startsWith("/data/") ? false : null;
  const links = pricing || session?.isOrgMember ? [...LINKS, { href: "/pricing", label: "Pricing" }] : LINKS;
  const drawer = useRef<HTMLDialogElement>(null);
  // Back / forward can change the route without a click in the drawer.
  useEffect(() => drawer.current?.close(), [pathname]);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Link href="/" prefetch={prefetch} className="mr-2 flex items-baseline gap-2">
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
                prefetch={prefetch}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "relative px-3 py-2 font-headline text-[15px] font-bold uppercase tracking-wide transition-colors hover:text-foreground",
                  active
                    ? "text-foreground after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-score"
                    : "text-muted-foreground"
                )}
              >
                {l.label}
              </Link>
            );
          })}
          <LearnMenu pathname={pathname} />
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <div className="hidden sm:contents"><MemberAction /></div>
          <ThemeToggle />
          <button
            type="button"
            className={clsx(iconButton, "lg:hidden")}
            aria-label="Open menu"
            aria-haspopup="dialog"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu className="size-5" />
          </button>
          <dialog
            ref={drawer}
            aria-label="SportsDataverse navigation"
            className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-72 overflow-y-auto border-l bg-background p-0 text-foreground shadow-lg backdrop:bg-black/50 motion-safe:open:animate-in motion-safe:open:slide-in-from-right"
            onClick={(event) => {
              if (event.target === event.currentTarget) event.currentTarget.close();
            }}
          >
            <div className="min-h-full p-6">
              <button
                className="absolute top-4 right-4 rounded-sm p-1 hover:bg-secondary"
                aria-label="Close menu"
                onClick={() => drawer.current?.close()}
              >
                <X className="size-4" />
              </button>
              <span className="font-script text-xl text-primary">SportsDataverse</span>
              <nav className="mt-6 flex flex-col gap-1" onClick={() => drawer.current?.close()}>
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
            </div>
          </dialog>
        </div>
      </div>
    </header>
  );
}
