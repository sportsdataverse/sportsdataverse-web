import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import { textLink } from "@components/site/PublicDataPage";
import SharePractice from "@components/site/SharePractice";
import SeatPractice from "@components/site/SeatPractice";

export const metadata = { title: "Practice a project handoff" };

export default function Sharing() {
  return <div className="mx-auto max-w-4xl space-y-6 px-4 pb-20">
    <PageHeader title="Practice a project handoff">
      Try two independent scenarios with fictional North and South clubs. No projects, invitations or accounts change.
    </PageHeader>
    <Link className={textLink} href="/data/tools">All data tools</Link>
    <SharePractice />
    <SeatPractice />
  </div>;
}
