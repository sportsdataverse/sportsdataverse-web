import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import PricingTabs from "@components/site/PricingTabs";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@components/ui/table";
import { signupEnabled } from "@lib/accountApi";
import { isFlagOn } from "@lib/flagGate";
import { audience } from "@lib/flags";
import { LIVE_LEAGUES, fmtCalls } from "@lib/tiers";
import { datasets, type DisplayPlan as Tier } from "@lib/planCatalog";
import { planReadiness } from "@lib/planReadiness";
import { blocker, services, type Readiness } from "@lib/planFit";

// The `pricing` flag (lib/flags.ts) gates this page: off, it is the site's 404 with no page title.
export async function generateMetadata(): Promise<Metadata> {
  if (!(await isFlagOn("pricing"))) return {};
  // Search engines see it, and lib/sitemap.ts lists it, once the flag is on for everyone.
  return {
    title: "Compare plans",
    description: "SportsDataverse Data API plans side by side: price, calls, request rate, live play-by-play and exports.",
    ...(audience("pricing").everyone ? {} : { robots: { index: false } }),
  };
}

export const dynamic = "force-dynamic";

const yes = (b: boolean) => (b ? "Yes" : "No");
// Enterprise's calls and rate a minute are a floor the contract sets (sdv-db overrides only those)
const from = (t: Tier) => (t.priceFrom ? "from " : "");

const rows = (ready: Readiness): { label: string; cell: (t: Tier) => string }[] => [
  { label: "Price a month", cell: (t) => `${from(t)}$${t.priceUsd}` },
  { label: "Calls a month", cell: (t) => `${from(t)}${fmtCalls(t.monthlyCalls)}` },
  { label: "Requests a minute", cell: (t) => `${from(t)}${fmtCalls(t.perMinute)}` },
  { label: "Rows a request", cell: (t) => (t.maxRows ? fmtCalls(t.maxRows) : "No plan cap") },
  { label: "API keys", cell: (t) => String(t.keys) },
  { label: "Historical REST", cell: (t) => yes(!blocker(t,"history",ready)) },
  ...datasets.map(dataset => ({
    label: services[dataset], cell: (t: Tier) => {
      const reason = blocker(t,dataset,ready);
      return reason === "Dataset unavailable" ? "Unverified" : yes(!reason);
    },
  })),
  { label: "Historical GraphQL", cell: (t) => yes(!blocker(t,'graphql',ready)) },
  { label: "GraphQL subscriptions", cell: (t) => yes(!blocker(t,'subscription',ready)) },
  { label: "Live play-by-play", cell: (t) => yes(!blocker(t,'live',ready)) },
  { label: "Live feed console", cell: (t) => !blocker(t,'feed',ready) ? `${t.streams} streams` : "No" },
  { label: "Whole-season export", cell: (t) => yes(!blocker(t,'export',ready)) },
];

export default async function ComparePage() {
  if (!(await isFlagOn("pricing"))) notFound();
  const {plans:tiers, ready} = await planReadiness();
  const ROWS = rows(ready);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20">
      <PageHeader title="Compare plans">Every Data API plan side by side. The packages and open data stay free.</PageHeader>
      <PricingTabs current="/pricing/compare" />
      <p className="mt-4 text-sm" role="status">
        {!ready.catalog ? "Showing standard prices and limits. Feature availability could not be verified."
          : !ready.workspace ? "The workspace is closed. Hosted features are unavailable."
          : "A verified dataset has at least one readable source. Coverage varies by league and season."}
      </p>
      <Table className="mt-8">
        <TableCaption className="sr-only">Data API plans compared</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">
              <span className="sr-only">Feature</span>
            </TableHead>
            {tiers.map((t) => (
              <TableHead key={t.name} scope="col">
                {t.name === "academic" ? t.label : <Link className="underline" href={`/pricing#${t.name}`}>{t.label}</Link>}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map((r) => (
            <TableRow key={r.label}>
              <TableHead scope="row">
                {r.label}
                {tiers.find(t => r.cell(t) === "Yes")?.label && (
                  <span className="block text-xs text-muted-foreground">From {tiers.find(t => r.cell(t) === "Yes")?.label}</span>
                )}
              </TableHead>
              {tiers.map((t) => (
                <TableCell key={t.name}>{r.cell(t)}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="mt-4 text-xs text-muted-foreground">
        Academic costs nothing: sign up with a .edu or .ac.uk email. Enterprise&apos;s calls and requests a minute are a
        floor set by contract. {tiers.some(t => !blocker(t,"live",ready)) && <>Live snapshots cover {LIVE_LEAGUES.join(", ")}. </>}
        Console access depends on an approved feed. No plan includes a right to redistribute what the API adds to the open data releases (see the{" "}
        {signupEnabled() ? (
          <Link className="underline" href="/api-terms">
            API terms
          </Link>
        ) : (
          "API terms"
        )}
        ), and none includes sportsbook odds tables:{" "}
        <Link className="underline" href="/pricing">
          see Pricing
        </Link>
        .
      </p>
    </div>
  );
}
