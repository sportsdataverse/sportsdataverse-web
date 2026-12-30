import Image from "next/image";
import Link from "next/link";
import EmbedSnippet from "@components/site/EmbedSnippet";
import PageHeader from "@components/site/PageHeader";
import { textLink } from "@components/site/PublicDataPage";
import { chartEmbed } from "@lib/chartEmbed";
import { publicCharts } from "@lib/publicCharts";

export const metadata = { title: "Public chart embeds" };

const action = textLink + " inline-flex min-h-11 items-center";
const summary = "cursor-pointer py-3 font-semibold";

export default function EmbedsPage() {
  return <div className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
    <PageHeader title="Public chart embeds">Copy a chart into an article or website with its source and SportsDataverse credit.</PageHeader>
    <p className="text-sm">Keep the credit, text alternative and link with these free images.
      High-resolution workspace exports start on <Link prefetch={false} className={textLink} href="/pricing">Hobby</Link>.</p>
    <nav aria-label="Chart season" className="flex flex-wrap items-center gap-x-5 text-sm">
      Jump to season
      {publicCharts.map(chart => <a key={chart.id} href={"#" + chart.id} className={action}>{chart.season}</a>)}
    </nav>
    {publicCharts.map((chart, index) => {
      const { rows, total, links, sql, markdown, download } = chartEmbed(chart);
      return <section key={chart.id} id={chart.id} aria-labelledby={chart.id + "-title"} tabIndex={-1}
        className="grid scroll-mt-24 items-start gap-5 border-t pt-5 text-sm md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <h2 id={chart.id + "-title"} className="font-headline text-2xl font-bold">{chart.title}</h2>
          <Image unoptimized width={480} height={290} className="h-auto w-full max-w-[480px] rounded-lg border"
            loading={index === 0 ? "eager" : "lazy"} src={chart.path} alt={chart.alt} />
          <details>
            <summary className={summary}>Rankings and release details</summary>
            <ol className="divide-y tabular-nums">
              {rows.map(row => <li key={row.team} className="flex justify-between gap-2 py-2">
                <span>Rank {row.rank} · {row.team}</span>
                <span>{row.rebounds.toLocaleString("en-US")} rebounds</span>
              </li>)}
            </ol>
            <p className="py-2 font-bold">Top five total · {total.toLocaleString("en-US")} rebounds</p>
            <p className="break-all">Release SHA-256 · {chart.source.digest}</p>
          </details>
          <div className="flex flex-wrap gap-x-4">
            <a className={action} download={chart.id + ".csv"}
              href={"data:text/csv;charset=utf-8," + encodeURIComponent(download)}>Download chart CSV</a>
            <a className={action} href={chart.source.url}>ESPN team season CSV</a>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <EmbedSnippet format="HTML" code={chart.snippet} />
          <details>
            <summary className={summary}>Markdown</summary>
            <EmbedSnippet format="Markdown" code={markdown} />
          </details>
          <p>Ranked by <code>totalRebounds</code>. Run the season’s rebounds example and compare the first five rows.</p>
          <div className="flex flex-wrap gap-x-4">
            {sql && <a href={sql} className={action}>SQL explorer</a>}
            <a href={links.catalog} className={action}>Season catalog</a>
            <a href={links.path} className={action}>Verify CSV</a>
          </div>
        </div>
      </section>;
    })}
  </div>;
}
