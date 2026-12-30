import Link from "next/link";
import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import CoverageMatrix from "@components/site/CoverageMatrix";
import { availability } from "@lib/availability";
import { archive, license } from "@lib/publicData";
import { coverageSelection, type CoverageParams } from "@lib/coverageView";
import counts from "../../../../content/publicCoverage.json";

export const metadata = { title: "Data availability" };

export default async function AvailabilityPage({ searchParams }: { searchParams: Promise<CoverageParams> }) {
  const rows = availability(counts);
  const initial = coverageSelection(rows, await searchParams);
  return <PublicDataPage current="availability" title="Data availability"
    intro="Check how often a field is populated. Select a season to compare it with another year or open a cell for row counts.">
    {initial ? <>
      <CoverageMatrix key={JSON.stringify(initial)} rows={rows} initial={initial} />
      <p className="text-sm text-muted-foreground">
        Missing means no row has a usable value. Unknown means there is no release or verified count.
        Counts use every row of each verified CSV. Blank values, missing-value codes and team placeholders
        in player names are excluded. A recorded zero counts as populated. Coverage measures presence only.
        {" "}ESPN via <a className={textLink} href={archive}>SportsDataverse</a>
        {" "}· <a className={textLink} href={license}>CC BY 4.0</a>
        {" "}· <Link prefetch={false} className={textLink} href="/data/releases">Download source files</Link>
      </p>
    </> :
      <section data-coverage className={panel}>
        <h2 className="font-headline text-xl font-bold uppercase">This coverage view is unavailable</h2>
        <p>Choose a public dataset, field and season to create a new link.</p>
        <Link className={textLink} href="/data/availability">Browse all coverage</Link>
      </section>}
  </PublicDataPage>;
}
