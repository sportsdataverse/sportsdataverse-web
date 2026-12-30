import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import CsvProfiler from "@components/site/CsvProfiler";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Local CSV profile" };

export default function ProfilePage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Inspect a CSV">
      Find gaps and repeats before joining your data. The profiler reads the file on this device.
    </PageHeader>
    <CsvProfiler />
    <p><Link href="/data/validate" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Validate a CSV with reusable rules
    </Link></p>
    <Link href="/data/reconcile" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Compare two CSV versions by key
    </Link>
    <p className="text-sm">For SportsDataverse downloads, <Link href="/data/quality" prefetch={false} className={textLink}>
      verify the release checksum</Link> separately. A complete column can still contain incorrect values.</p>
  </div>;
}
