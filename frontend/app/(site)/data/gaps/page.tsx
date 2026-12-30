import PageHeader from "@components/site/PageHeader";
import CalendarAudit from "@components/site/CalendarAudit";
import { textLink } from "@components/site/PublicDataPage";

export const metadata = { title: "Find missing dates in a CSV" };

export default function GapsPage() {
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Find missing dates">
      Check a scheduled delivery for gaps. Pick a calendar and see which dates to request again for each team or feed.
    </PageHeader>
    <CalendarAudit />
    <div className="flex flex-wrap gap-x-6">
      <a className={textLink + " inline-flex min-h-11 items-center"} href="/data/validate">Check field values</a>
      <a className={textLink + " inline-flex min-h-11 items-center"} href="/data/budget">Estimate API calls</a>
    </div>
  </div>;
}
