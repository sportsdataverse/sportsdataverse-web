import PageHeader from "@components/site/PageHeader";
import SquareSeries from "@components/site/SquareSeries";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { buttonVariants } from "@components/ui/buttonVariants";
import { frontier, weights } from "@lib/benchmarkFrontier";
import { metrics, samples, seasons, type Choices } from "@lib/teamBenchmarks";
import { license } from "@lib/publicData";
import { sqlTeams } from "@lib/sqlTeams";

export const metadata = { title: "NBA trade-offs" };
const action = textLink + " inline-flex min-h-11 items-center";
const select = control + " min-h-11 min-w-0 max-sm:text-base";
const base = "/data/benchmarks/frontier";

export default async function FrontierPage({ searchParams }: { searchParams: Promise<Choices> }) {
  const result = frontier(await searchParams);
  if (!result) return <div className="mx-auto max-w-4xl px-4 pb-12">
    <PageHeader title="NBA trade-offs">Choose two distinct measures and a whole percentage from 0 to 100.</PageHeader>
    <a className={action} href={base}>Reset trade-offs</a>
  </div>;
  const { first, second, share, selected, rows, link } = result;
  const tiers = rows.filter(r => r.depth === 1);
  const references = (codes: string[]) => codes.length ? codes.map(code =>
    <a key={code} className={action + " pr-3"} href={link({team:code}) + "#results"}>{code}</a>) : "None";
  const download = link().replace("?", "/teams.csv?");
  return <div className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
    <PageHeader compact title="NBA trade-offs">Which teams stay near the top when the balance between two measures changes?</PageHeader>
    <form key={link()} action={base + "#results"} className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid min-w-0 gap-1">Season ending
        <select className={select} name="season" defaultValue={first.year}>{seasons.map(y => <option key={y}>{y}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Minimum games
        <select className={select} name="min" defaultValue={first.min}>{samples.map(n => <option key={n}>{n}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Focus team
        <select className={select} name="team" defaultValue={first.focus.code}>
          {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>
      {[first, second].map((measure,i) => <label key={i} className="grid min-w-0 gap-1">{i ? "Second measure" : "First measure"}
        <select className={select} name={i ? "partner" : "metric"} defaultValue={measure.key}>
          {metrics.map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>)}
      <label className="grid min-w-0 gap-1">First measure weight
        <select className={select} name="share" defaultValue={share}>
          {weights.map(w => <option key={w} value={w}>{w}%</option>)}
        </select>
      </label>
      <button className={buttonVariants({ className: "min-h-11" })}>Compare weights</button>
      <a className={action} href={base}>Reset trade-offs</a>
    </form>
    <section id="results" tabIndex={-1} className={panel + " scroll-mt-24 tabular-nums"}>
      <h2 className="text-2xl font-bold">{first.year} · {rows.length} eligible teams</h2>
      <p>At least {first.min} {first.min === "1" ? "game" : "games"} · {share}% {first.label} · {100-Number(share)}% {second.label}</p>
      <p className="text-sm">Each team earns two units per beaten peer and one per tie on each measure. Higher values win except for turnovers.
        Weighted unit totals determine ranks. Ties share the better place and skip the next position.</p>
      {first.year === 2026 && <p>Samples range from 4 to 82 games in the source. Short samples can distort comparisons, especially totals.</p>}
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={action} href={link({share:"50"}) + "#results"}>Equal weights</a>
        <a className={action} href={link({metric:second.key,partner:first.key,share:String(100-Number(share))}) + "#results"}>Swap measures</a>
        <a className={action} href={link() + "#results"}>Link to comparison</a>
      </div>
      <h3 className="text-xl font-bold">Tier 1 · {tiers.length} teams</h3>
      <p>No eligible rival matches or beats these teams on both measures while beating them on at least one. Remove each tier in turn to find the next one. Changing weights leaves tiers fixed.</p>
      <div>{references(tiers.map(r => r.code))}</div>
      <h3 className="text-xl font-bold">{first.focus.name}</h3>
      {selected ? <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <p className="font-bold">Rank {selected.rank} · Tier {selected.depth} · {selected.games} games</p>
          <p>Places gained vs equal weights · {selected.shift}</p>
          <p>Rank range {selected.best}–{selected.worst} · Top five in {selected.topFive} of 101 scenarios · First in {selected.wins}</p>
          <p>Each whole percentage gets one scenario, including the two single-measure endpoints. Counts include tied ranks.</p>
          <a className={action} href={link({share:String(selected.bestAt[0])}) + "#results"}>First best rank at {selected.bestAt[0]}%</a>
          <div>Blocked by · {references(selected.blockers)}</div>
          <details><summary className="min-h-11 cursor-pointer">Teams behind on both or tied on one ({selected.leads.length})</summary>{references(selected.leads)}</details>
        </div>
        <div className="min-w-0">
          <SquareSeries label="share" metric="Rank" rows={selected.ranks.flatMap((r,i) =>
            i%10 === 0 ? [{ share: i+"%", Rank:r }] : [])}/>
          <p className="text-sm">First measure weight at ten-point intervals. A smaller rank is better. The download includes every one-point step.</p>
          <a className={action} download href={download + "&detail=weights"}>Download 101 scenarios (CSV)</a>
        </div>
      </div> : <p>Below the minimum. <a className={action} href={link({min:"1"}) + "#results"}>Include shorter samples</a></p>}
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">All eligible teams</h2>
      <p>First · {first.label} · Second · {second.label}. Select a code to inspect its position.</p>
      <table className="w-full text-right text-sm tabular-nums max-sm:text-xs">
        <caption className="sr-only">Rank, team, tier and both reported values</caption>
        <thead><tr>{["Rank","Team","Tier","First","Second"].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.code} className={"border-t" + (r===selected ? " bg-muted font-bold" : "")}>
          <td>{r.rank}</td><th scope="row"><a className={action} aria-current={r===selected ? "true" : undefined}
            href={link({team:r.code}) + "#results"}>{r.code}</a></th>
          <td>{r.depth}</td><td>{r.valueA.toFixed(first.digits)}</td><td>{r.valueB.toFixed(second.digits)}</td>
        </tr>)}</tbody>
      </table>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={action} download href={download}>Download team comparison (CSV)</a>
        <a className={action} href={first.link()}>First benchmark</a><a className={action} href={second.link()}>Second benchmark</a>
        <a className={action} href={first.source.url}>ESPN via SportsDataverse</a><a className={action} href={license}>CC BY 4.0</a>
      </div>
    </section>
  </div>;
}
