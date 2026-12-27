import Image from "next/image";
import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import { publicCharts } from "@lib/publicCharts";

export const metadata = { title: "Public chart embeds" };

export default function EmbedsPage() {
  return <div className="mx-auto max-w-5xl space-y-8 px-4 pb-20">
    <PageHeader title="Public chart embeds">Copy a chart into an article or website with its source and SportsDataverse credit.</PageHeader>
    <p className="text-sm">These free images fit narrow screens. Keep the credit, text alternative and link when embedding.
      High-resolution workspace exports start on <Link className="underline" href="/pricing">Hobby</Link>.</p>
    {publicCharts.map(chart => <section key={chart.id} id={chart.id}
      className="grid scroll-mt-24 items-center gap-5 border-t pt-5 md:grid-cols-2">
      <div className="space-y-2">
        <h2 className="font-display text-xl font-semibold">{chart.title}</h2>
        <Image unoptimized width={480} height={290} className="h-auto w-full max-w-[480px] rounded-lg border"
          src={chart.path} alt={chart.alt} />
        <details className="text-sm">
          <summary className="cursor-pointer">Text alternative and release details</summary>
          <p>{chart.alt}</p>
          <p className="break-all">Release SHA-256 · {chart.source.digest}</p>
        </details>
      </div>
      <div className="min-w-0 space-y-3 text-sm">
        <label className="grid gap-2">Embed HTML
          <textarea readOnly value={chart.snippet} rows={9} className="w-full rounded-md border bg-muted p-3 font-mono text-xs" />
        </label>
        <p>Ranked by totalRebounds in the <a className="underline" href={chart.source.url}>ESPN team season CSV</a>.
          Reproduce this chart with the example in the <Link href="/data/sql" className="underline">SQL explorer</Link> for that season.</p>
      </div>
    </section>)}
  </div>;
}
