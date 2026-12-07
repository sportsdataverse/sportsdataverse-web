import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import PricingTabs from "@components/site/PricingTabs";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@components/ui/table";
import { isFlagOn } from "@lib/flagGate";
import { TIERS, fmtCalls, type Tier } from "@lib/tiers";

// The `pricing` flag (lib/flags.ts) gates this page: off, it is the site's 404 with no title.
export async function generateMetadata(): Promise<Metadata> {
  if (!(await isFlagOn("pricing"))) return {};
  // Preview until launch; lib/sitemap.ts also keeps it out on this text. Drop it when the flag goes public.
  return { title: "Compare plans", robots: { index: false } };
}

export const dynamic = "force-dynamic";

const yes = (b: boolean) => (b ? "Yes" : "—");
// Commercial's limits are a floor: the contract sets the real ones
const from = (t: Tier) => (t.priceFrom ? "from " : "");

const ROWS: { label: string; cell: (t: Tier) => string }[] = [
  { label: "Price a month", cell: (t) => `${from(t)}$${t.priceUsd}` },
  { label: "Calls a month", cell: (t) => `${from(t)}${fmtCalls(t.monthlyCalls)}` },
  { label: "Requests a minute", cell: (t) => `${from(t)}${fmtCalls(t.perMinute)}` },
  { label: "Rows a request", cell: (t) => (t.maxRows ? fmtCalls(t.maxRows) : "Route limit") },
  { label: "API keys", cell: (t) => `${from(t)}${t.keys}` },
  { label: "Live play-by-play", cell: (t) => (t.live ? "Yes (college football, NFL)" : "—") },
  { label: "Whole-season export", cell: (t) => yes(t.bulkExport) },
  { label: "Redistribution licence", cell: (t) => yes(t.redistribution) },
];

export default async function ComparePage() {
  if (!(await isFlagOn("pricing"))) notFound();
  const tiers = Object.values(TIERS);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20">
      <PageHeader title="Compare plans">Every Data API plan side by side. The packages and open data stay free.</PageHeader>
      <PricingTabs current="/pricing/compare" />
      <Table className="mt-8">
        <TableCaption className="sr-only">Data API plans compared</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">
              <span className="sr-only">Feature</span>
            </TableHead>
            {tiers.map((t) => (
              <TableHead key={t.name} scope="col">
                {t.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map((r) => (
            <TableRow key={r.label}>
              <TableHead scope="row">{r.label}</TableHead>
              {tiers.map((t) => (
                <TableCell key={t.name}>{r.cell(t)}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="mt-4 text-xs text-muted-foreground">
        Academic is Free with a .edu or .ac.uk email. Commercial&apos;s limits are a floor; the contract sets the real ones.
      </p>
    </div>
  );
}
