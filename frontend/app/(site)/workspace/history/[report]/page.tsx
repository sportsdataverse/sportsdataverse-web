import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@lib/auth";
import { signupEnabled } from "@lib/accountApi";
import { catalog } from "@lib/history/catalog";
import PageHeader from "@components/site/PageHeader";
import HistoricalReport from "@components/site/HistoricalReport";

export const metadata = { title: "Historical analysis", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function HistoryDetail({ params }: { params: Promise<{ report: string }> }) {
  const { report } = await params;
  if (!signupEnabled() || !Object.hasOwn(catalog, report)) notFound();
  if (!(await auth())?.owner) redirect("/signin?callbackUrl=" + encodeURIComponent("/workspace/history/" + report));
  const def = catalog[report];
  return <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
    <PageHeader title={def.title}>{def.description}</PageHeader>
    <Link href="/workspace/history" className="underline">All historical reports</Link>
    {report === "games" && process.env.SDV_HISTORY_NBA_REPORTS_APPROVED !== "1"
      ? <p>NBA.com reports are unavailable pending source clearance.</p>
      : <HistoricalReport key={report} name={report} definition={def} />}
  </div>;
}
