import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import { catalog } from "@lib/history/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Historical analysis" };

export default function History() {
  return <div className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
    <PageHeader title="Historical analysis">Browse report coverage. Each run checks your current account and dataset permissions.</PageHeader>
    <Link className="underline" href="/workspace">Back to workspace</Link>
    <div className="grid gap-4 md:grid-cols-2">
      {Object.entries(catalog).filter(([, report]) => !report.lab || process.env.SDV_SPORTS_LABS === "1").map(([slug, report]) =>
        <Link key={slug} href={"/workspace/history/" + slug} className="space-y-2 rounded-lg border bg-card p-5 hover:border-primary">
          <span className="text-xs uppercase text-muted-foreground">{report.developer ? "Developer" : "Hobby"} and above</span>
          <h2 className="text-xl font-semibold">{report.title}</h2>
          <p className="text-sm">{report.description}</p>
        </Link>)}
    </div>
  </div>;
}
