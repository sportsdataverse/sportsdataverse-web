import Image from "next/image";
import Link from "next/link";
import CodeSnippet from "@components/site/CodeSnippet";
import PageHeader from "@components/site/PageHeader";
import { textLink } from "@components/site/PublicDataPage";
import { chartEmbed, collectionId } from "@lib/chartEmbed";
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
      <a href={"/api/public/charts/" + collectionId + "/csv"} download className={action}>All seasons CSV</a>
    </nav>
    <p className="text-sm">Ranked by <code>totalRebounds</code>. The 2026 file mixes samples of 4 to 82 games.
      {" "}<a className={textLink} href="/data/benchmarks?season=2026&metric=avgRebounds">Compare rebounds per game with a minimum sample</a>.</p>
    {publicCharts.map((chart, index) => {
      const { rows, total, links, sql, markdown } = chartEmbed(chart);
      return <section key={chart.id} id={chart.id} aria-labelledby={chart.id + "-title"} tabIndex={-1}
        className="grid scroll-mt-24 items-start gap-5 border-t pt-5 text-sm md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <h2 id={chart.id + "-title"} className="font-headline text-2xl font-bold">{chart.title}</h2>
          <Image unoptimized width={480} height={290} className="h-auto w-full max-w-[480px] rounded-lg border"
            loading={index === 0 ? "eager" : "lazy"} src={chart.path} alt={chart.alt} />
          <details>
            <summary className={summary}>Rankings and release details</summary>
            <ol className="divide-y tabular-nums">
              {rows.map(row => <li key={row.team} className="py-2">
                Rank {row.rank} · {row.team} · {row.rebounds.toLocaleString("en-US")} rebounds
              </li>)}
            </ol>
            <p className="py-2 font-bold">Top five total · {total.toLocaleString("en-US")} rebounds</p>
            <p className="break-all">Release SHA-256 · {chart.source.digest}</p>
          </details>
          <div className="flex flex-wrap gap-x-4">
            <a className={action} download={chart.id + ".png"} href={chart.path}>Download PNG</a>
            <a className={action} download href={chart.path + "/csv"}>Download chart CSV</a>
            <a className={action} href={chart.source.url}>ESPN team season CSV</a>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <CodeSnippet label="Embed HTML" rows={9} format="HTML" code={chart.snippet} />
          <details>
            <summary className={summary}>Markdown</summary>
            <CodeSnippet label="Embed Markdown" rows={7} format="Markdown" code={markdown} />
          </details>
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
