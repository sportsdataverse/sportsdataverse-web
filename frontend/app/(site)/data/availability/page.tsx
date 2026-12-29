import Link from "next/link";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import CoverageMatrix from "@components/site/CoverageMatrix";
import { availability } from "@lib/availability";
import { coverageSelection, type CoverageParams } from "@lib/coverageView";
import counts from "../../../../content/publicCoverage.json";

export const metadata = { title: "Data availability" };

export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<CoverageParams> }) {
  const rows = availability(counts);
  const initial = coverageSelection(rows, await searchParams);
  return <PublicDataPage current="availability" title="Data availability"
    intro="Check how often a field is populated. Select a season to compare it with another year or open a cell for row counts.">
    {initial ? <CoverageMatrix key={JSON.stringify(initial)} rows={rows} initial={initial} /> :
      <section className={panel}>
        <h2 className="font-headline text-xl font-bold uppercase">This coverage view is unavailable</h2>
        <p>Choose a public dataset, field and season to create a new link.</p>
        <Link className={textLink} href="/data/availability">Browse all coverage</Link>
      </section>}
  </PublicDataPage>;
}
