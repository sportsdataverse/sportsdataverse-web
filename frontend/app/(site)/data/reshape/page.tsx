import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvReshape from "@components/site/CsvReshape";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Reshape a CSV from wide to long" };

export default function ReshapePage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Reshape a CSV">
      Turn season columns into individual records. Keep player or team IDs alongside each measurement, all in your browser.
    </PageHeader>
    <CsvReshape />
    <Link href="/data/summarize" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Summarize the reshaped file
    </Link>
  </div>;
}
