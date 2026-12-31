import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import type { RestSearch } from "@lib/restReport";
import { streakFilters, streakReport } from "@lib/streaks";

export const metadata = { title: "NBA streak explorer" };
const link = textLink + " inline-flex min-h-11 items-center";
const labels = { season: "Season ending", outcome: "Results", team: "Team", opponent: "Includes opponent",
  min: "Minimum games", status: "Ending", sort: "Order by" };
const keys = Object.keys(labels) as (keyof typeof labels)[];
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 1 });
type Report = NonNullable<ReturnType<typeof streakReport>>;
type Streak = Report["rows"][number];
const result = (r: Streak) => r.length + " " + (r.outcome === "Wins"
  ? (r.length === 1 ? "win" : "wins") : (r.length === 1 ? "loss" : "losses"));
const record = (ref: string) => "/data/lookup?record=" + ref + "#record";

function Run({ report }: { report: Report }) {
  const { selected: r, query, source } = report;
  const next = r.breaker;
  return <section id="run" tabIndex={-1} className={panel + " scroll-mt-24 text-sm tabular-nums"}>
    <h2 className="text-xl font-bold">{r.team} · {result(r)}</h2>
    <p>{r.first} through {r.last} · {r.days} calendar {r.days === 1 ? "day" : "days"} including both dates</p>
    <p>{r.home} home · {r.length - r.home} away · {r.close} decided by five points or fewer<br/>
      Net points {signed.format(r.net)} · Average margin {signed.format(r.mean)}</p>
    {next ? <p>Streak ended with
      {" "}<a className={link} href={record(next.ref)}>{next.points}–{next.allowed} vs. {next.opponent} on {next.date}</a></p> :
      <p>Reached the team’s last archived game. No later game is available in this season.</p>}
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={"/data/streaks?" + query({ pick: r.id }) + "#run"}>Link to this streak</a>
      <a className={link} href={"/data/streaks/runs.csv?" + query({ pick: r.id, detail: "games" })} download>Download games CSV</a>
      <a className={link} href={"/data/rest?" + new URLSearchParams({ season: String(source.year), team: r.team }) + "#games"}>Season workload</a>
      <a className={link} href={"/data/splits?" + new URLSearchParams({
        season: String(source.year), team: r.team, pivot: r.first,
      })}>Compare before this streak</a>
    </div>
    <SquareSeries metric="Point margin" label="day" rows={r.games.map(g => ({ day: g.date, "Point margin": g.margin }))}/>
    <details>
      <summary className="cursor-pointer py-3 font-semibold">Scores and opponents ({r.length})</summary>
      <ol className="divide-y">{r.games.map(g => <li key={g.ref}>
        <a className={link} href={record(g.ref)}>{g.date} · {g.side} vs. {g.opponent}</a>
        <p className="pb-2">{g.points}–{g.allowed} · Margin {signed.format(g.margin)}</p>
      </li>)}</ol>
    </details>
    <a className={link} href="#results">Back to streaks</a>
  </section>;
}

function Milestones({ report }: { report:Report }) {
  const { milestones,query }=report;
  const href=(pick:string)=>"/data/streaks?"+query({pick})+"#run";
  return <section id="milestones" className={panel+" scroll-mt-24 text-sm tabular-nums"}>
    <h2 className="text-xl font-bold">Which streaks continued?</h2>
    <p>All matching pages, starting at the minimum length. Each streak contributes once at every length reached.
      A missing next game stays out of the continuation rate. Filters such as ending or opponent can depend on
      later results, so these rates describe the sample only.</p>
    <p>Close means the game reaching that length finished within five points. Fractions below count continuations
      among runs with a known next result.</p>
    <ol className="max-h-96 divide-y overflow-y-auto" tabIndex={0} aria-label="Streak milestones">
      {milestones.map(m=><li key={m.length} className="py-3">
        <strong>Length {m.length} · {m.reached} reached · {m.unknown} unknown</strong>
        <p>{m.continued} continued · {m.broken} broken · {m.rate===null ? "No known next result" :
          (100*m.rate).toFixed(1)+"% continued"}</p>
        <p>Close {m.close_observed ? m.close_continued+"/"+m.close_observed : "–"} ·
          {" "}Wider {m.other_observed ? m.other_continued+"/"+m.other_observed : "–"}</p>
        <div className="flex flex-wrap gap-x-4">
          {m.example && <a className={link} href={href(m.example)}>Reached {m.length+1} · {m.example}</a>}
          {m.ending && <a className={link} href={href(m.ending)}>Broken after {m.length} · {m.ending}</a>}
        </div>
      </li>)}
    </ol>
    <a className={link} download href={"/data/streaks/runs.csv?"+query({detail:"milestones"})}>Download milestones CSV</a>
  </section>;
}

function Results({ report }: { report: Report }) {
  const { rows, visible, selected, pages, page, query, filters } = report;
  const pageUrl = (n: number) => "/data/streaks?" + query({ page: String(n) }) + "#results";
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <section id="results" tabIndex={-1} className={panel + " scroll-mt-24 text-sm tabular-nums"}>
      <h2 className="text-xl font-bold">{rows.length} {rows.length === 1 ? "streak" : "streaks"} · {filters.season}</h2>
      {rows.length ? <>
        <p>{filters.sort} · {filters.outcome} · Minimum {filters.min}.
          Closest average sorts by the size of the mean margin. Later finishes come first for ties.</p>
        <div className="flex flex-wrap gap-x-4">
          <a className={link} href={"/data/streaks/runs.csv?" + query()} download>Download all matches CSV</a>
          <a className={link} href={pageUrl(page)}>Link to this page</a>
        </div>
        <ol className="divide-y">{visible.map(r => <li className={"py-1" + (r === selected ? " bg-muted px-2" : "")} key={r.id}>
          <a className={link} aria-current={r === selected ? "true" : undefined}
            href={"/data/streaks?" + query({ pick: r.id }) + "#run"}>{r.team} · {result(r)}</a>
          <p className="pb-1">{r.first} – {r.last} · Avg {signed.format(r.mean)}</p>
        </li>)}</ol>
        <nav aria-label="Streak pages" className="flex flex-wrap items-center gap-x-4">
          {page > 1 && <a href={pageUrl(page - 1)} className={link}>Previous</a>}
          Page {page} of {pages}
          {page < pages && <a href={pageUrl(page + 1)} className={link}>Next</a>}
        </nav>
      </> : <a className={link} href={"/data/streaks?" + new URLSearchParams({
        season: filters.season, team: filters.team, min: "1", outcome: "Both",
      }) + "#results"}>See every streak for this selection</a>}
    </section>
    {selected && <Run report={report}/>}
    {selected && <Milestones report={report}/>}
  </div>;
}

export default async function StreaksPage({ searchParams }: { searchParams: Promise<RestSearch> }) {
  const report = streakReport(await searchParams);
  return <div className="mx-auto max-w-6xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA streak explorer">Trace consecutive wins and losses across each club’s full archived season, including playoffs.
      Ties end a streak. Each new season starts fresh.</PageHeader>
    <form action="/data/streaks#results" key={report?.query().toString()} className={panel + " text-sm"}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {keys.map(key => <label key={key} className={"grid min-w-0 gap-1" +
          (["team", "opponent", "min", "status", "sort"].includes(key) ? " max-sm:col-span-2" : "")}>{labels[key]}
          <select name={key} className={control + " min-h-11 min-w-0 max-sm:text-base"} defaultValue={report?.filters[key]}>
            {streakFilters[key].map(choice => <option key={choice}>{choice}</option>)}
          </select>
        </label>)}
      </div>
      <p>Choosing an opponent keeps the entire streak whenever that matchup appears. Home and away use schedule designations.</p>
      <div className="flex gap-x-4">
        <button className={buttonVariants({ className: "min-h-11" })} type="submit">Find streaks</button>
        <a className={link} href="/data/streaks">Reset</a>
      </div>
    </form>
    {report ? <>
      <Results report={report}/>
      <div className="flex flex-wrap gap-x-4 text-sm">
        <a className={link} href={report.source.url}>ESPN schedule via SportsDataverse</a>
        <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + report.source.year}>Verify schedule</a>
        <a className={link} href={license}>CC BY 4.0</a>
      </div>
    </> : <p id="results" role="alert">Choose listed filters, different clubs and an available streak or page.</p>}
  </div>;
}
