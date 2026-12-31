import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvPivot from "@components/site/CsvPivot";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Pivot a CSV locally" };

export default function PivotPage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Pivot a CSV">
      Turn repeated records into a comparison table. Put teams down the left and seasons across the top.
    </PageHeader>
    <CsvPivot />
    <Link href="/data/reshape" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Turn columns back into records
    </Link>
  </div>;
}
