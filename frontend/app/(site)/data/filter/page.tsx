import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvFilter from "@components/site/CsvFilter";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Filter CSV rows" };

export default function Page() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Filter CSV rows">
      Keep a season, team or range of scores. Check which conditions matched each record before saving both sides of the split.
    </PageHeader>
    <CsvFilter />
    <Link href="/data/summarize" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Summarize the rows you kept
    </Link>
  </div>;
}
