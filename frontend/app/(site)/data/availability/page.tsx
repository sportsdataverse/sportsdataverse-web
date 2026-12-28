import PublicDataPage from "@components/site/PublicDataPage";
import CoverageMatrix from "@components/site/CoverageMatrix";
import { availability } from "@lib/availability";
import counts from "../../../../content/publicCoverage.json";

export const metadata = { title: "Data availability" };

export default async function AvailabilityPage({ searchParams }: {
  searchParams: Promise<{ dataset?: string | string[] }>;
}) {
  const requested = (await searchParams).dataset;
  const rows = availability(counts);
  const initial = rows.find(r => r.slug === requested)?.slug ?? "";
  return <PublicDataPage current="availability" title="Data availability"
    intro="Check how often a field is populated in each public release. Select a percentage to see its row counts.">
    <CoverageMatrix key={initial} rows={rows} initial={initial} />
  </PublicDataPage>;
}
