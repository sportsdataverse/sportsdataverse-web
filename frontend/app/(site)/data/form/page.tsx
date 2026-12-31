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

function Targets({ report }: { report: Report }) {
  const { current, history, length, index, metric, query } = report;
  const { target, lower, checks, runs, latest, hits, longestHit, longestMiss, worst } = history;
  const href = (end: string) => "/data/form?" + query(end) + "#results";
  const compare = query(current.end);
  compare.delete("target");
  const unit = metric === "Win %" ? "percentage points" : "points per game";
  return <section className={panel} id="targets">
    <h3 className="text-lg font-bold">Target history through {current.last}</h3>
    <p>Meet the target when {metric} is {lower ? "at most" : "at least"} {target === null
      ? "the value for the previous full block of " + length + " matching games. The first " + length + " windows have no such block."
      : target.toFixed(2) + (metric === "Win %" ? "%" : " points per game") + "."} Consecutive windows overlap. Runs count windows, not games.</p>
    {!latest ? <p>Need {length - index} more matching games for a comparison. Set a fixed target to include earlier windows.</p> : <>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div><dt>Selected target</dt><dd className="text-lg font-bold">{latest.benchmark.toFixed(2)}</dd>
          {latest.prior && <dd><a className={link} href={href(latest.prior.end)}>Inspect benchmark block</a></dd>}</div>
        <div><dt>Current run</dt><dd className="text-lg font-bold">{latest.position} {latest.hit ? "met" : "missed"}</dd>
          <dd>{Math.abs(latest.gap).toFixed(2)} {unit} {latest.gap === 0 ? "from target" : latest.hit ? "ahead of target" : "short of target"}</dd></div>
        <div><dt>Target met</dt><dd className="text-lg font-bold">{hits} of {checks.length} · {(100 * hits / checks.length).toFixed(1)}%</dd>
          <dd>Changes between met and missed · {runs.length - 1}</dd></div>
      </dl>
      <div className="flex flex-wrap gap-x-4">
        {longestHit && <a className={link} href={href(longestHit.finish.end)}>Longest run meeting target · {longestHit.count}</a>}
        {longestMiss && <a className={link} href={href(longestMiss.finish.end)}>Longest run missing target · {longestMiss.count}</a>}
        {worst && <a className={link} href={href(worst.window.end)}>Largest shortfall · {(-worst.gap).toFixed(2)} {unit}</a>}
      </div>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Inspect runs by window end date</summary>
        <p>Links open the first or last window in each run. Tied extremes use the most recent end date.</p>
        <ol className="max-h-72 divide-y overflow-y-auto">{runs.slice().reverse().map(r =>
          <li key={r.start.end} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
            <strong>{r.hit ? "Met" : "Missed"} · {r.count}</strong>
            <span><a className={link} href={href(r.start.end)}>{r.start.last}</a>
              {r.count > 1 && <> to <a className={link} href={href(r.finish.end)}>{r.finish.last}</a></>}</span>
          </li>)}</ol>
      </details>
      <a className={link} download href={"/data/form/records.csv?" + query(current.end) + "&detail=targets"}>
        Download target history CSV</a>
    </>}
    {target !== null && <a className={link} href={"/data/form?" + compare + "#targets"}>Use prior blocks instead</a>}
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
    <Targets report={report}/>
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
  const { filters, through, first, last, query, history } = report ?? rollingForm({})!;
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
        <label className="col-span-2 grid min-w-0 gap-1">Fixed target
          <input type="number" name="target" defaultValue={history.target ?? ""} className={input}
            aria-describedby="target-help" placeholder="Previous full block" step="0.01" min="-300" max="300"/>
        </label>
        <label className="col-span-2 grid min-w-0 gap-1">Through date
          <input type="date" name="through" defaultValue={through} className={input}/>
        </label>
      </div>
      <p id="target-help">Optional target for the selected measure. Use 0 to 100 for win percentage, −300 to 300 for margin,
        or 0 to 300 for scoring. Leave blank to compare each window with its prior block.</p>
      <p>Choose {first} to {last} or leave blank for the full season. Days off use the unfiltered schedule.</p>
      <div className="flex gap-x-4">
        <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Show form</button>
        <a className={link} href="/data/form">Reset</a>
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p id="results" role="alert">Check the season, date, window and target range. Use at most two decimal places. The form shows default settings.</p>}
  </div>;
}
