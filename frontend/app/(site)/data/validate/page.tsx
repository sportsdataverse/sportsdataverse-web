import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvValidator, { ReplayPanel } from "@components/site/CsvValidator";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Validate a CSV locally" };

export default function ValidatePage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Validate a CSV">
      Check a release against your own rules. Reuse the checks on later files and trace errors to their source rows.
    </PageHeader>
    <CsvValidator />
    <ReplayPanel />
    <Link href="/data/profile" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Inspect column types and missing values
    </Link>
  </div>;
}
