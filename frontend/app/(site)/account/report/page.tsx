import Link from "next/link";
import { notFound } from "next/navigation";
import { signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import PageHeader from "@components/site/PageHeader";
import PrivateReports from "@components/site/PrivateReports";

export const metadata = { title: "Private reports", robots: { index: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

export default async function ReportPage() {
  if (process.env.SDV_REPORTS_ENABLED !== "1" || !signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  return <div className="mx-auto max-w-3xl space-y-6 px-4 pb-20">
    <PageHeader title="Private reports">Manage recurring reads and email notifications for your saved queries.</PageHeader>
    {owner ? <PrivateReports newsletter={process.env.SDV_NEWSLETTER_PREVIEW === "1"}/> : <p><Link href="/signin" target="_blank" rel="noreferrer" className="underline">Sign in</Link> with the email account that requested this report, then refresh this page.</p>}
    <Link href="/workspace" className="block underline">Back to workspace</Link>
  </div>;
}
