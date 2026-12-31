import PageHeader from "@components/site/PageHeader";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { metrics, samples, type Choices } from "@lib/teamBenchmarks";
import { breadth, movers, comparisons } from "@lib/teamMovers";
import { sqlTeams } from "@lib/sqlTeams";
import { releaseLinks } from "@lib/qualityView";
import { license } from "@lib/publicData";

export const metadata = { title: "NBA team movers" };
const action = textLink + " inline-flex min-h-11 items-center";
const select = control + " min-h-11 min-w-0 max-sm:text-base";

function signed(value: number, digits: number) {
  const n = Number(value.toFixed(digits));
  return (n > 0 ? "+" : "") + n.toFixed(digits);
}

function Breadth({report}: {report: NonNullable<ReturnType<typeof movers>>}) {
  const {teams,selected}=breadth(report);
  const { link, current }=report;
  return <section id="breadth" className={panel+" scroll-mt-24 tabular-nums"} aria-label="Change across measures">
    <h2 className="text-xl font-bold">How broadly did each team improve?</h2>
    <p>Compare {metrics.length} measures across the same {teams.length} teams. Lower turnovers count as improvement.
      Some measures overlap, including total rebounds and rebounds per game. Counts describe changes without weighting them.</p>
    {selected ? <>
      <h3 className="text-lg font-bold">{current.focus.name}</h3>
      <p>Values · {selected.improved} improved · {selected.declined} declined · {selected.flat} unchanged</p>
      <p>Ranks · {selected.gained} rose · {selected.lost} fell · {selected.held} held</p>
      <p>{selected.opposite} measures moved opposite their rank. Counts use unrounded values and exclude ties from opposite moves.</p>
      <details>
        <summary className="cursor-pointer py-3">Inspect all measures</summary>
        <ul className="divide-y">{selected.results.map(r=><li className="py-2" key={r.metric}>
          <a href={link({metric:r.metric})+"#results"} className={action}>{r.label}</a> · {r.movement}
          {r.opposite && <strong> · Rank moved the other way</strong>}
          <p>{r.before.toFixed(r.digits)} → {r.after.toFixed(r.digits)} · Rank {r.from} → {r.to}</p>
        </li>)}</ul>
      </details>
    </> : <p>{current.focus.code} did not qualify for both seasons.</p>}
    <details>
      <summary className="cursor-pointer py-3">Teams by number of improvements</summary>
      <p>Teams with the same count appear alphabetically.</p>
      <ol className="divide-y">{teams.map(t=><li key={t.team}>
        <a className={action} href={link({team:t.team})+"#breadth"}>
          {t.team} · Improved in {t.improved} measures · Rose in {t.gained} ranks</a>
      </li>)}</ol>
    </details>
    <a className={action} download href={link().replace("?", "/table.csv?")+"&detail=breadth"}>Download all measures CSV</a>
  </section>;
}

export default async function MoversPage({ searchParams }: { searchParams: Promise<Choices> }) {
  const report = movers(await searchParams);
  if (!report) return <div className="mx-auto max-w-5xl space-y-5 px-4">
    <PageHeader title="NBA team movers">Choose a listed season pair, team, measure and ordering.</PageHeader>
    <a className={action} href="/data/movers">Reset comparison</a>
  </div>;
  const { current, prior, rows, selected, sort, order, label, median, link } = report;
  const { focus, year, key, min, digits, ascending } = current;
  const precision = sort === "places" ? 0 : sort === "relative" ? 2 : digits;
  const unit = key.endsWith("Pct") ? " percentage points" : "";
  const heading = sort === "delta" && unit ? "Change (pp)" : label;
  const history = current.history.filter(r => r.year === prior.year || r.year === year);

  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="NBA team movers">See which teams changed most between two published seasons.</PageHeader>
    <form key={link()} action="/data/movers#results" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid min-w-0 gap-1">Seasons ending
        <select className={select} name="season" defaultValue={year}>
          <option value="2025">2024 to 2025</option><option value="2026">2025 to 2026</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Measure
        <select className={select} name="metric" defaultValue={key}>
          {metrics.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Minimum games each season
        <select className={select} name="min" defaultValue={min}>{samples.map(n => <option key={n}>{n}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Rank by
        <select className={select} name="by" defaultValue={sort}>
          {comparisons.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Order
        <select className={select} name="order" defaultValue={order}>
          <option value="high">Largest first</option><option value="low">Smallest first</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Focus team
        <select className={select} name="team" defaultValue={focus.code}>
          {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>
      <button className={buttonVariants({className:"min-h-11"})}>Compare seasons</button>
      <a className={action} href="/data/movers">Reset comparison</a>
    </form>
    <section id="results" tabIndex={-1} className={panel + " scroll-mt-24 tabular-nums"}>
      <h2 className="text-2xl font-bold">{current.label} · {prior.year} to {year}</h2>
      {year === 2026 && <p className="border-l-2 border-primary pl-3">2026 samples range from 4 to 82 games.
        Short runs can distort changes, especially totals. <a className={textLink} href={link({ min:"82" }) + "#results"}>Require 82 games</a></p>}
      <p>{rows.length} of 30 teams met the minimum in both years. Median {heading.toLowerCase()} {signed(median, precision + 1)}.</p>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-xl font-bold">{focus.name}</h3>
          <p>{history.map(r => r.year + " · " + r.games + " games").join(" / ")}</p>
          {selected ? <>
            <p>Change {signed(selected.delta, digits)}{unit} · Relative change {signed(selected.relative, 2)}%</p>
            <p>Team rank {selected.from} → {selected.to} · Places gained {signed(selected.places, 0)}</p>
          </> : <p>Below the minimum. <a className={textLink} href={link({min:"1"}) + "#results"}>Include shorter samples</a></p>}
          <div className="flex flex-wrap gap-x-5 text-sm">{[prior, current].map(s =>
            <a className={action} key={s.year} href={s.link() + "#results"}>{s.year} benchmarks</a>)}</div>
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold">First five in this order</h3>
          <SquareSeries label="team" metric={heading} rows={rows.slice(0,5).map(r =>
            ({ team:r.code, [heading]:Number(r[sort].toFixed(precision)) }))}/>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={action} href={"/data/weights?" + new URLSearchParams({season:String(year),team:focus.code,min,
          [key]:ascending ? "-1" : "1"})}>Build a weighted ranking</a>
        <a className={action} href={link() + "#results"}>Link to comparison</a>
        <a className={action} href={link({order:order === "high" ? "low" : "high"}) + "#results"}>Reverse order</a>
        <a className={action} download href={link().replace("?", "/table.csv?")}>Download {rows.length} teams (CSV)</a>
      </div>
      <p className="text-sm">Subtract the earlier value from the later one{unit && " for percentage points (pp)"}. Relative change divides that difference by the earlier value.
        Team ranks use the same teams in both years, {ascending ? "lowest" : "highest"} value first. Exact ties share rank before rounding.</p>
      <table className="w-full text-right text-sm max-sm:text-xs">
        <caption className="sr-only">Teams ranked by {label} for {current.label}</caption>
        <thead><tr>{["Rank","Team",prior.year,year,heading].map(h =>
          <th className="max-sm:max-w-16" key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr className={"border-t" + (r === selected ? " bg-muted font-bold" : "")} key={r.code}>
          <td>{r.rank}</td><th scope="row"><a className={action} aria-current={r === selected ? "true" : undefined}
            href={link({team:r.code}) + "#results"}>{r.code}</a></th>
          <td>{r.start.value.toFixed(digits)}</td><td>{r.end.value.toFixed(digits)}</td><td>{signed(r[sort], precision)}</td>
        </tr>)}</tbody>
      </table>
      <div className="flex flex-wrap gap-x-5 text-sm">
        {[prior, current].map(s => <a className={action} key={s.year}
          href={releaseLinks({slug:"nba-team-stats",year:s.year}).path}>Verify {s.year} release</a>)}
        <a className={action} href={license}>ESPN via SportsDataverse · CC BY 4.0</a>
      </div>
    </section>
    <Breadth report={report}/>
  </div>;
}
