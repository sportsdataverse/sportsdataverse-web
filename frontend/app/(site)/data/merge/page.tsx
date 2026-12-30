import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvMerge from "@components/site/CsvMerge";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Merge CSV files locally" };

export default function MergePage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Merge CSV files">
      Match records, choose the columns to keep and save a combined file on this device.
    </PageHeader>
    <CsvMerge />
    <Link href="/data/joins" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Check key coverage in the join planner
    </Link>
  </div>;
}
