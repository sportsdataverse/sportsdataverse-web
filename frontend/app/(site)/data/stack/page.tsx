import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvStack from "@components/site/CsvStack";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Stack two CSVs by column name" };

export default function StackPage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Stack two CSVs">
      Append rows from two deliveries, line up their fields by name and check for repeated records before saving.
    </PageHeader>
    <CsvStack />
    <Link href="/data/merge" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Join columns by a shared key
    </Link>
  </div>;
}
