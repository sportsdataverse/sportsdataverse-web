import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvSummary from "@components/site/CsvSummary";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Grouped CSV summaries" };

export default function SummaryPage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Summarize a CSV">
      Compare groups on this device. Try points by team, then split the results by venue.
    </PageHeader>
    <CsvSummary />
    <p>Need to check individual rows? <Link className={textLink} prefetch={false} href="/data/profile">Inspect a CSV</Link></p>
  </div>;
}
