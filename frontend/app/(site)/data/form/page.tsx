import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import type { RestSearch } from "@lib/restReport";
import { formFilters, rollingForm } from "@lib/rollingForm";

export const metadata = { title: "NBA rolling form" };
const link = textLink + " inline-flex min-h-11 items-center";
const labels = { team: "Team", season: "Season ending", length: "Games per window", metric: "Measure",
  side: "Designation", rest: "Days off" };
const keys = Object.keys(labels) as (keyof typeof labels)[];
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const signed = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
type Report = NonNullable<ReturnType<typeof rollingForm>>;

function Changes({ report }: { report: Report }) {
  const { current, previous, prior, baseline, metric, value, sample, dropped } = report;
  const references = [
    ["One game earlier", previous], ["Prior full block", prior], ["All to date", baseline],
  ] as const;
  const added = sample.at(-1)!;
  return <section className={panel}>
    <h3 className="text-lg font-bold">{metric} · {value(current).toFixed(2)}</h3>
    <p>{current.first} to {current.last} · {current.wins} wins, {current.losses} losses, {current.ties} ties</p>
    <dl className="grid grid-cols-2 gap-3">
      {(["Scored", "Allowed", "Margin", "Win %"] as const).map(key =>
        <div key={key} className="border-l-2 border-primary pl-2"><dt>{key}</dt>
          <dd className="text-lg font-bold">{current[key].toFixed(2)}</dd></div>)}
    </dl>
    <table className="w-full text-right">
      <caption className="sr-only">Change in {metric} relative to each baseline</caption>
      <thead><tr><th scope="col" className="text-left">Baseline</th><th scope="col">Value</th><th scope="col">Change</th></tr></thead>
      <tbody>{references.map(([name, w]) => <tr key={name} className="border-t">
        <th scope="row" className="py-2 text-left">{name}</th>
        <td>{w ? value(w).toFixed(2) : "—"}</td><td>{w ? signed.format(value(current) - value(w)) : "—"}</td>
      </tr>)}</tbody>
    </table>
    <p>The prior block uses the same number of games with no overlap. The full average includes
      all {baseline!.games} matching games through {current.last}. A dash means too few earlier games.</p>
    {dropped && <p>Compared with the previous window, {dropped.opponent} on {dropped.date} ({signed.format(dropped.margin)})
      dropped out and {added.opponent} on {added.date} ({signed.format(added.margin)}) came in. Values in parentheses are margins.</p>}
  </section>;
}

function History({ report }: { report: Report }) {
  const { current, previous, next, prior, windows, high, low, metric, recent, value, query } = report;
  const jumps = [["First", windows[0]], ["Previous", previous], ["Prior block", prior], ["Next", next],
    ["Latest", windows.at(-1)], ["Highest", high], ["Lowest", low]] as const;
  const href = (end: string) => "/data/form?" + query(end) + "#results";
  return <section className={panel}>
    <h3 className="text-lg font-bold">Window history</h3>
    <nav className="flex flex-wrap gap-x-4" aria-label="Choose a window">
      {jumps.map(([name, w]) => w && <a key={name} className={link} href={href(w.end)}>
        {name}{(name === "Highest" || name === "Lowest") && " · " + value(w).toFixed(2)}
      </a>)}
    </nav>
    <p>High and low cover all filtered windows and use the latest end date on ties.
      Lower points allowed indicate fewer points conceded.</p>
    <SquareSeries metric={metric} label="End" rows={recent.map(w =>
      ({ End: w.last, [metric]: Number(value(w).toFixed(2)) }))}/>
    <details>
      <summary className="cursor-pointer py-3 font-semibold">Open a window by end date</summary>
      <ol className="max-h-64 divide-y overflow-y-auto">{windows.map(w => <li key={w.end}>
        <a className={link + " w-full justify-between gap-2 px-1 focus-visible:-outline-offset-2 aria-current:bg-muted"}
          href={href(w.end)} aria-current={w.end === current.end ? "true" : undefined}>
          <span>{w.last}</span><span>{value(w).toFixed(2)}</span>
        </a>
      </li>)}</ol>
    </details>
  </section>;
}

function Results({ report }: { report: Report }) {
  const { source, filters, windows, games, current, sample, query } = report;
  const all = new URLSearchParams({ team: filters.team, season: filters.season });
  if (!current) return <section id="results" className={panel}>
    <h2 className="font-bold">Too few matching games</h2>
    <p>Found {games.length} of {filters.length} required. Try a shorter window or fewer filters.</p>
    <a href={"/data/form?" + all + "#results"} className={link}>Use full season defaults</a>
  </section>;
  const csv = "/data/form/records.csv?" + query(current.end);
  const split = new URLSearchParams({ team: filters.team, season: filters.season,
    pivot: current.first, side: filters.side, rest: filters.rest });
  return <section id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{filters.team} · {source.year}</h2>
    <p>{windows.length} windows from {games.length} matching games. Each step moves by one game.
      Overlapping windows share results. The plot shows up to 12 windows ending with your selection.</p>
    <p>Scoring measures are points per game. Margin subtracts points allowed from points scored.
      Ties count as half a win. Changes in win percentage use percentage points.</p>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={"/data/form?" + query(current.end) + "#results"}>Link to window</a>
      <a className={link} download href={csv}>Download all windows CSV</a>
      <a className={link} download href={csv + "&detail=games"}>Download selected games CSV</a>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Changes report={report}/>
      <History report={report}/>
    </div>
    <section className={panel}>
      <h3 className="text-lg font-bold">Selected games</h3>
      <ol className="divide-y">{sample.map(g => <li key={g.ref} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
        <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>{g.date} · {g.side} vs. {g.opponent}</a>
        <span>{g.points}–{g.allowed} · Margin {signed.format(g.margin)}</span>
      </li>)}</ol>
      <a className={link} href={"/data/splits?" + split + "#results"}>Split the season at this window’s start</a>
    </section>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={source.url}>ESPN schedule via SportsDataverse</a>
      <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify schedule</a>
      <a className={link} href={license}>CC BY 4.0</a>
    </div>
  </section>;
}

export default async function FormPage({ searchParams }: { searchParams: Promise<RestSearch> }) {
  const report = rollingForm(await searchParams);
  const { filters, through, first, last, query } = report ?? rollingForm({})!;
  return <div className="mx-auto max-w-6xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA rolling form">Follow a team over consecutive matching games.
      The released schedule includes postseason scores when available.</PageHeader>
    <form key={query().toString()} action="/data/form#results" className={panel + " text-sm"}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {keys.map(key => <label key={key} className={"grid min-w-0 gap-1" + (key === "team" || key === "rest" ? " max-sm:col-span-2" : "")}>
          {labels[key]}<select name={key} defaultValue={filters[key]} className={input}>
            {formFilters[key].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>)}
        <label className="col-span-2 grid min-w-0 gap-1">Through date
          <input type="date" name="through" defaultValue={through} className={input}/>
        </label>
      </div>
      <p>Choose {first} to {last} or leave blank for the full season. Days off use the unfiltered schedule.</p>
      <div className="flex gap-x-4">
        <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Show form</button>
        <a className={link} href="/data/form">Reset</a>
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p id="results" role="alert">Choose a valid season, date and window. The form shows default settings.</p>}
  </div>;
}
