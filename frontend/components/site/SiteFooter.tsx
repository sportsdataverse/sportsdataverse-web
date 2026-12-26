import Link from "next/link";
import NewsletterSignup from "@components/site/NewsletterSignup";
import TrackedLink from "@components/site/TrackedLink";
import { signupEnabled } from "@lib/accountApi";
import { audience } from "@lib/flags";
import { DO_REFERRAL_URL, KOFI_URL, PATREON_URL, PAYPAL_URL } from "@content/support";

const GROUPS: {
  title: string;
  links: { href: string; label: string; external?: boolean; track?: { event: "follow_click" | "support_click"; platform: string } }[];
}[] = [
  {
    title: "Site",
    links: [
      { href: "/packages", label: "Packages" },
      { href: "/projects", label: "Projects" },
      { href: "/blog", label: "Blog" },
      { href: "/about", label: "About" },
      { href: "/stats", label: "Stats" },
      { href: "/status", label: "Status" },
      // In every static page, like "Data API" below: only once the flag is on for everyone.
      ...(audience("pricing").everyone ? [{ href: "/pricing", label: "Pricing" }] : []),
      { href: "/snippets", label: "Snippets" },
      { href: "/resources", label: "Resources" },
    ],
  },
  {
    title: "Docs",
    links: [
      { href: "https://py.sportsdataverse.org", label: "Python (sportsdataverse-py)", external: true },
      { href: "https://js.sportsdataverse.org", label: "Node.js (sportsdataverse.js)", external: true },
      { href: "https://r.sportsdataverse.org", label: "R (sportsdataverse-R)", external: true },
      // The footer is in every static page, so it follows the flag only once that is on for everyone.
      ...(audience("api_docs").everyone ? [{ href: "/api-docs", label: "Data API" }] : []),
    ],
  },
  {
    title: "Community",
    links: [
      { href: "/join", label: "Join — newsletter & Discord" },
      { href: "https://github.com/sportsdataverse", label: "GitHub", external: true, track: { event: "follow_click", platform: "github" } },
      { href: "https://bsky.app/profile/sportsdataverse.org", label: "Bluesky — @sportsdataverse.org", external: true, track: { event: "follow_click", platform: "bluesky" } },
      { href: "https://twitter.com/sportsdataverse", label: "Twitter / X", external: true, track: { event: "follow_click", platform: "twitter" } },
    ],
  },
  {
    title: "Support",
    links: [
      { href: PATREON_URL, label: "Patreon membership", external: true, track: { event: "support_click", platform: "patreon" } },
      { href: KOFI_URL, label: "Donate — Ko-fi", external: true, track: { event: "support_click", platform: "kofi" } },
      { href: PAYPAL_URL, label: "PayPal", external: true, track: { event: "support_click", platform: "paypal" } },
      { href: DO_REFERRAL_URL, label: "DigitalOcean credit", external: true, track: { event: "support_click", platform: "digitalocean" } },
    ],
  },
];

const LEGAL = [
  { href: "/terms", label: "Terms" },
  { href: "/api-terms", label: "API terms" },
  { href: "/privacy", label: "Privacy" },
];

export default function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 md:grid-cols-6">
        <div className="md:col-span-2">
          <span className="font-script text-xl text-primary">SportsDataverse</span>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Open-source sports data and tooling — play-by-play, models, and
            packages in R, Python, and Node.js, free for everyone.
          </p>
          <NewsletterSignup placement="footer" />
        </div>
        {GROUPS.map((g) => (
          <div key={g.title}>
            <h3 className="font-sans text-sm font-medium text-muted-foreground">{g.title}</h3>
            <ul className="mt-4 space-y-2.5">
              {g.links.map((l) => (
                <li key={l.href}>
                  {l.external ? (
                    l.track ? (
                      <TrackedLink
                        href={l.href}
                        event={l.track.event}
                        platform={l.track.platform}
                        placement="footer"
                        className="text-sm text-foreground/80 transition-colors hover:text-primary"
                      >
                        {l.label}
                      </TrackedLink>
                    ) : (
                      <a
                        href={l.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-foreground/80 transition-colors hover:text-primary"
                      >
                        {l.label}
                      </a>
                    )
                  ) : (
                    <Link
                      href={l.href}
                      className="text-sm text-foreground/80 transition-colors hover:text-primary"
                    >
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border py-4 text-center font-mono text-xs text-muted-foreground">
        © {new Date().getFullYear()} SportsDataverse · open data ·{" "}
        <TrackedLink href={KOFI_URL} event="support_click" platform="kofi" placement="footer-bar" className="transition-colors hover:text-primary">
          Donate
        </TrackedLink>
        {/* Draft legal pages: preview flag only until counsel signs off. */}
        {signupEnabled() &&
          LEGAL.map((l) => (
            <span key={l.href}>
              <span aria-hidden="true">{" · "}</span>
              <Link href={l.href} className="transition-colors hover:text-primary">
                {l.label}
              </Link>
            </span>
          ))}
      </div>
    </footer>
  );
}
