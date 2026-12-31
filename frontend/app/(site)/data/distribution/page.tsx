import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvDistribution from "@components/site/CsvDistribution";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Explore a CSV distribution" };

export default function Page() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Explore a CSV distribution">
      See where a score falls, check for unusual values and trace a range back to individual rows.
    </PageHeader>
    <CsvDistribution />
    <Link href="/data/profile" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Check every column in a CSV
    </Link>
  </div>;
}
