import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import Reconcile from "@components/site/Reconcile";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Compare CSV versions" };

export default function ReconcilePage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Compare CSV versions">
      Find corrections, additions and removed records by matching the same identifier across two snapshots.
    </PageHeader>
    <Reconcile />
    <Link href="/data/profile" prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}>
      Inspect one file for duplicate keys
    </Link>
  </div>;
}
