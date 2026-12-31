import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvDedupe from "@components/site/CsvDedupe";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Resolve duplicate CSV records" };

export default function DedupePage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Resolve duplicate records">
      Identify repeated keys, compare conflicting values and choose one complete record to keep for each key.
    </PageHeader>
    <CsvDedupe />
    <Link href="/data/joins" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Plan a join with the cleaned file
    </Link>
  </div>;
}
