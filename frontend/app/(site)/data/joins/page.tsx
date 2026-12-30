import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import JoinPlanner from "@components/site/JoinPlanner";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "CSV join planner" };

export default function JoinPage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Plan a CSV join">
      Check how many rows two files would produce together. This estimate uses key counts and leaves both files intact.
    </PageHeader>
    <JoinPlanner />
    <p><Link href="/data/merge" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Merge two CSV files and download the result
    </Link></p>
    <Link href="/data/profile" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Inspect a single file for repeats
    </Link>
  </div>;
}
