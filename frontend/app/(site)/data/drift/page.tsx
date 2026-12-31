import PageHeader from "@components/site/PageHeader";
import SchemaReview from "@components/site/SchemaReview";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Compare CSV schemas" };

export default function DriftPage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Compare CSV schemas">
      Check a new delivery against a previous file. Find missing fields, new value types and IDs that no longer identify one row.
    </PageHeader>
    <SchemaReview />
    <div className="flex flex-wrap gap-x-6">
      <a className={textLink + " inline-flex min-h-11 items-center"} href="/data/validate">Validate incoming values</a>
      <a className={textLink + " inline-flex min-h-11 items-center"} href="/data/reconcile">Compare rows by key</a>
    </div>
  </div>;
}
