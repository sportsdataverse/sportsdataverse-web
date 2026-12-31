import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { sqlTeams } from "@lib/sqlTeams";
import { seriesLeads, teamSeries, start, end, sides, windows, type SeriesSearch } from "@lib/teamSeries";

export const metadata = { title: "NBA head-to-head history" };
const field = control + " min-w-0 min-h-11 max-sm:text-base";
const link = textLink + " inline-flex min-h-11 items-center";
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
type Report = NonNullable<ReturnType<typeof teamSeries>>;
const record = (t: Pick<Report["total"], "wins" | "losses" | "ties">) => [t.wins, t.losses, t.ties].join("–");
const url = "/data/series?";

function Leads({report}: {report: Report}) {
  const { rows, query, filters:{team,other} } = report;
  const {points,drawdown,recovery,opposite,even,byWins,byPoints}=seriesLeads(rows,team,other);
  const latest = points[points.length-1];
  const evidence = (i:number) => "/data/lookup?record="+rows[i].ref+"#record";
  return <section className={panel} aria-label="Series leads">
    <h3 className="text-lg font-bold">Who led after each meeting?</h3>
    <p>After {points.length} meetings · By wins {latest.ahead_by_record} · By total points {latest.ahead_by_points}</p>
    <p>Leader changes by wins {byWins} · By points {byPoints} · Split leaders {opposite} · Level records {even}</p>
    <p>Switches compare the last two nonlevel leads, skipping ties. Split leaders require different clubs ahead.
      The point difference for {team} starts at zero before the first selected game.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><h4 className="font-semibold">Largest fall from a high</h4>
        {drawdown ? <a className={link} href={evidence(drawdown.meeting-1)}>
          {drawdown.off_peak} points by {rows[drawdown.meeting-1].date}
        </a> : "No falls"}</div>
      <div><h4 className="font-semibold">Largest rise from a low</h4>
        {recovery ? <a className={link} href={evidence(recovery.meeting-1)}>
          {recovery.above_low} points by {rows[recovery.meeting-1].date}
        </a> : "No rises"}</div>
    </div>
    <details>
      <summary className="cursor-pointer py-3">Inspect postgame leads</summary>
      <ol className="divide-y">{points.map((d,i)=><li key={rows[i].ref} className="py-2">
        <a className={link} href={evidence(i)}>{rows[i].date} · Meeting {d.meeting}</a>
        {d.opposite && <strong> · Split leaders</strong>}
        <p>Wins · {d.ahead_by_record} {Math.abs(d.edge)} {d.win_switch && "· New leader"}</p>
        <p>Points · {d.ahead_by_points} {Math.abs(d.net)} {d.net_switch && "· New leader"}</p>
        <p>{team} · {d.off_peak} points below highest difference · {d.above_low} above lowest</p>
      </li>)}</ol>
    </details>
    <a className={link} download href={"/data/series/results.csv?"+query({detail:"leads"})}>Download series leads CSV</a>
  </section>;
}

function History({ report }: { report: Report }) {
  const { first, second, filters, rows, total, query, swap, bySeason, available, archive } = report;
  const { team, other, from, through, side } = filters;
  const run = rows.at(-1)?.run;
  return <section id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{first.name} vs. {second.name}</h2>
    <p>{from} to {through} · {team} {side === "All" ? "home and away" : side.toLowerCase()} · {rows.length} of {available} matching games</p>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={url + swap + "#results"}>Swap teams</a>
      <a className={link} href={url + query() + "#results"}>Link to series</a>
      {rows.length < archive && <a className={link} href={url + new URLSearchParams({ team, other }) + "#results"}>All {archive} meetings</a>}
    </div>
    {rows.length === 0 ? <p>No meetings match these filters. Try a wider date range or both designations.</p> : <>
      <div className={panel}>
        <h3 className="text-lg font-bold">{team} record · {record(total)}</h3>
        <p>{total.scored} points for · {total.allowed} against · Mean margin {signed.format(total.margin!)} points</p>
        <p>Latest run in sample · {run ? (run > 0 ? team : other) + " won " + Math.abs(run) : "Tie"}<br/>
          Longest winning runs · {team} {report.longest} · {other} {report.against}</p>
        <p>Records show wins, losses and ties for {team}. Runs follow the filtered meetings across seasons. A tie ends a winning run.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {([["Home", report.home], ["Away", report.away], ["Within 5 points", report.close]] as const).map(([label, t]) =>
            <div key={label}><h4 className="font-semibold">{label}</h4>{t.count ? record(t) : "No games"}</div>)}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4">
        <a download className={link} href={"/data/series/results.csv?" + query()}>Download games CSV</a>
        <a download className={link} href={"/data/series/results.csv?" + query({ detail: "seasons" })}>Download seasons CSV</a>
      </div>
      <Leads report={report}/>
      <section className={panel}>
        <h3 className="text-lg font-bold">Season records</h3>
        <p>Years refer to the season ending that year. Common opponents compares both clubs against shared opponents through the indicated date, starting at season opening.</p>
        {bySeason.map(s => <div key={s.source.year} className="border-t pt-3">
          <strong>{s.source.year} · {s.count ? record(s) + " · Mean margin " + signed.format(s.margin!) : "No games in sample"}</strong>
          <div className="flex flex-wrap gap-x-4">
            <a className={link} href={url + query({ from: s.from, through: s.through, last: "All" }) + "#results"}>All meetings in range for {s.source.year}</a>
            <a className={link} href={"/data/opponents?" + new URLSearchParams({ team, other, season: String(s.source.year), through: s.through }) + "#results"}>Common opponents through {s.through}</a>
            <a className={link} href={s.source.url}>{s.source.year} source CSV</a>
          </div>
        </div>)}
      </section>
      <section className={panel}>
        <h3 className="text-lg font-bold">Running point difference</h3>
        <p>Net points accumulate from the first displayed game. Positive totals favor {team}. Select a date for the source record.</p>
        <SquareSeries metric="Net points" label="date" rows={rows.map(g => ({ date: g.date, "Net points": g.net }))}/>
        <div className="divide-y">
          {rows.map(g => <div key={g.ref} className="flex flex-wrap items-center gap-x-4 py-1">
            <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>{g.date}</a>
            <span>{team} {g.side.toLowerCase()} · {g.scored}–{g.allowed} · {signed.format(g.margin)}</span>
            <span>Record {record(g)} · Net {signed.format(g.net)}</span>
          </div>)}
        </div>
      </section>
      <p>ESPN via SportsDataverse · <a className={link} href={license}>CC BY 4.0</a></p>
    </>}
  </section>;
}

export default async function SeriesPage({ searchParams }: { searchParams: Promise<SeriesSearch> }) {
  const report = teamSeries(await searchParams);
  const { filters, query } = report ?? teamSeries({})!;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA head-to-head history">Track every meeting between two teams across released seasons, including playoffs. Scores show the first team first.</PageHeader>
    <form action="/data/series#results" key={query().toString()} className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(["team", "other"] as const).map(k => <label key={k} className="grid min-w-0 gap-1">{k === "team" ? "First team" : "Second team"}
          <select name={k} className={field} defaultValue={filters[k]}>
            {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>)}
        <label className="grid min-w-0 gap-1">First team designation
          <select name="side" className={field} defaultValue={filters.side}>{sides.map(v => <option key={v}>{v}</option>)}</select>
        </label>
        {(["from", "through"] as const).map(k => <label key={k} className="grid min-w-0 gap-1">{k === "from" ? "Start date" : "Through date"}
          <input type="date" required name={k} min={start} max={end} defaultValue={filters[k]} className={field}/>
        </label>)}
        <label className="grid min-w-0 gap-1">Most recent meetings
          <select name="last" className={field} defaultValue={filters.last}>{windows.map(v => <option key={v}>{v}</option>)}</select>
        </label>
      </div>
      <p>Dates are inclusive. Choose the most recent meetings after date and home or away filters. Swap teams to keep the same games from the other perspective.</p>
      <div className="flex flex-wrap gap-x-4">
        <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Show series</button>
        <a className={link} href="/data/series">Reset</a>
      </div>
    </form>
    {report ? <History report={report}/> : <p id="results" role="alert">Choose different teams and ordered dates between {start} and {end}. Default filters are shown.</p>}
  </div>;
}
