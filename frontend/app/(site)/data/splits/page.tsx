import SplitTrends from "@components/site/SplitTrends";
import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import type { RestSearch } from "@lib/restReport";
import { scoringSplits, splitFilters } from "@lib/scoringSplits";
import { matchBy } from "@lib/splitPairs";

export const metadata = { title: "NBA scoring splits" };
const link = textLink + " inline-flex min-h-11 items-center";
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const labels = { team: "Team", opponent: "Opponent", season: "Season ending", side: "Designation",
  rest: "Days off", window: "Sample per period" };
const keys = Object.keys(labels) as (keyof typeof labels)[];
const signed = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
type Report = NonNullable<ReturnType<typeof scoringSplits>>;
const record = (r: Report["before"]) => r.games ? [r.wins, r.losses, r.ties].join("–") : "—";
const table = "w-full text-right text-sm tabular-nums max-sm:text-xs max-sm:[&_td]:px-1 max-sm:[&_th]:px-1";

function Periods({ report }: { report: Report }) {
  const { before, after, pivot } = report;
  const metrics = [
    ["points", "Scored"], ["allowed", "Allowed"], ["mean", "Margin"], ["rate", "Win %"],
  ] as const;
  return <section className={panel}>
    <h3 className="text-lg font-bold">Before and from {pivot}</h3>
    <table className={table}>
      <caption className="sr-only">Results per game before and from the selected date</caption>
      <thead><tr>{["Measure", "Before", "From", "Change"].map(h =>
        <th key={h} className="first:text-left" scope="col">{h}</th>)}</tr></thead>
      <tbody>
        <tr className="border-t"><th className="py-2 text-left" scope="row">Games</th>
          <td>{before.games}</td><td>{after.games}</td><td>—</td></tr>
        <tr className="border-t"><th className="py-2 text-left" scope="row">W–L–T</th>
          <td>{record(before)}</td><td>{record(after)}</td><td>—</td></tr>
        {metrics.map(([key, name]) => {
          const a = before[key], b = after[key];
          return <tr key={key} className={"border-t" + (key === "mean" ? " bg-muted font-bold" : "")}>
            <th className="py-2 text-left" scope="row">{name}</th>
            <td>{a?.toFixed(2) ?? "—"}</td><td>{b?.toFixed(2) ?? "—"}</td>
            <td>{a === null || b === null ? "—" : signed.format(b - a)}</td>
          </tr>;
        })}
        <tr className="border-t"><th className="py-2 text-left" scope="row">Within 5</th>
          <td>{before.close}</td><td>{after.close}</td><td>—</td></tr>
      </tbody>
    </table>
    <p>Scored, allowed and margin are points per game. Change subtracts the earlier average from the later one
      before rounding. Win percentage counts ties as half a win and changes in percentage points.
      Within 5 counts games decided by five points or fewer.</p>
    {(!before.games || !after.games) && <p>One period has no matching games. Choose a different date to measure change.</p>}
  </section>;
}

function Breakdown({ report }: { report: Report }) {
  const { months, venues } = report;
  return <section className={panel}>
    <h3 className="text-lg font-bold">By month and designation</h3>
    <table className={table}>
      <caption className="sr-only">Monthly and home or away records with mean margins</caption>
      <thead><tr>{["Group", "Games", "W–L–T", "Margin"].map(h =>
        <th key={h} scope="col" className="first:text-left">{h}</th>)}</tr></thead>
      <tbody>{[...months, ...venues].map(r => <tr key={r.label} className="border-t">
        <th className="py-2 text-left" scope="row">{r.label}</th><td>{r.games}</td><td>{record(r)}</td>
        <td>{r.mean === null ? "—" : signed.format(r.mean)}</td>
      </tr>)}</tbody>
    </table>
    <p>Both breakdowns use the same selected games across the two periods. Home and away follow the schedule, including neutral sites.</p>
    <SquareSeries metric="Mean margin" label="month" rows={months.map(m => ({
      month: m.label, "Mean margin": Number(m.mean!.toFixed(2)),
    }))}/>
  </section>;
}

function Scores({ report }: { report: Report }) {
  const { before, after, left, right, query } = report;
  return <section className={panel}>
    <h3 className="text-lg font-bold">Games around the split</h3>
    <p>Up to five selected games on either side. Open the original result or move the split to that date.</p>
    <div className="grid gap-4 md:grid-cols-2">
      {[{ label: "Before", totals: before, games: left.slice(-5) }, { label: "From", totals: after, games: right.slice(0,5) }]
        .map(({ label, totals, games }) => <div key={label}>
          <h4 className="font-bold">{label} · {totals.games ? totals.first + " to " + totals.last : "No games"}</h4>
          <ol className="divide-y">{games.map(g => <li key={g.ref} className="py-1">
            <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>
              {g.date} · {g.side} vs. {g.opponent}
            </a>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <span>{g.points}–{g.allowed} · Margin {signed.format(g.margin)}</span>
              <a className={link} href={"/data/splits?" + query({ pivot: g.date }) + "#results"}>Split on {g.date}</a>
            </div>
          </li>)}</ol>
        </div>)}
    </div>
  </section>;
}

function Matched({report}:{report:Report}) {
  const { matched:m, query, before, after }=report;
  return <section className={panel+" scroll-mt-24"} id="pairs">
    <h3 className="text-lg font-bold">Pair games across the split</h3>
    <p>Starting at the split date, match each selected game with the nearest unused earlier game
      from the other period. Rest uses known categories only. Every pair counts equally.</p>
    <nav aria-label="Pair games by" className="flex flex-wrap gap-x-4">
      {matchBy.map(basis=><a key={basis} aria-current={m.basis===basis?"true":undefined} className={link}
        href={"/data/splits?"+query({basis})+"#pairs"}>{basis}</a>)}
    </nav>
    <p>By {m.basis} · {m.pairs.length} pairs · {m.unusedBefore} unmatched before · {m.unusedAfter} unmatched from split</p>
    {m.change===null ? <p>No pairs found. Try another matching rule or a wider time window.</p> : <>
      <p>Mean margin change · All selected games {signed.format(after.mean!-before.mean!)} · Matched games {signed.format(m.change)}</p>
      <p>Paired scoring change {signed.format(m.scoring!)} · Reduction in points allowed {signed.format(m.prevention!)}</p>
      <p>{m.improved} improved · {m.flat} unchanged · {m.pairs.length-m.improved-m.flat} declined</p>
      <details>
        <summary className="py-3 cursor-pointer">Inspect pairs in date order</summary>
        <ol className="max-h-80 divide-y overflow-y-auto" tabIndex={0} aria-label="Matched game details">
          {m.pairs.map(p=><li key={p.game.ref} className="py-2">
            <strong>Margin change {signed.format(p.change)}</strong>
            {[p.prior,p.game].map(g=><div key={g.ref}>
              <a className={link} href={"/data/lookup?record="+g.ref+"#record"}>
                {g.date} · {g.side} vs. {g.opponent} · {g.rest} · {g.points}–{g.allowed}
              </a>
            </div>)}
          </li>)}
        </ol>
      </details>
      <a className={link} download href={"/data/splits/records.csv?"+query({detail:"pairs"})}>Download matched pairs CSV</a>
    </>}
  </section>;
}

function Results({ report }: { report: Report }) {
  const { source, filters, included, query, availableBefore, availableAfter, total } = report;
  return <div id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{filters.team} · {source.year}</h2>
    <p>{availableBefore} eligible before · {availableAfter} from {report.pivot} onward</p>
    <p>{included.length} of {total} season games selected. Differences can reflect opponents, rest or sample size.
      These comparisons cannot establish the cause of a change.</p>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={"/data/splits?" + query() + "#results"}>Link to split</a>
      {filters.window !== "All games" &&
        <a className={link} href={"/data/splits?" + query({ window: "All games" }) + "#results"}>Use all matching games</a>}
      {included.length > 0 && <>
        <a className={link} download href={"/data/splits/records.csv?" + query()}>Download splits CSV</a>
        <a className={link} download href={"/data/splits/records.csv?" + query({ detail: "games" })}>Download games CSV</a>
      </>}
    </div>
    {included.length > 0 ? <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Periods report={report}/>
        <Breakdown report={report}/>
      </div>
      <Scores report={report}/>
      <Matched report={report}/>
      <SplitTrends report={report}/>
    </> : <>
      <p>{availableBefore + availableAfter > 0 ? "Equal counts require games in both periods." : "No games match these filters."}</p>
      <a className={link} href={"/data/splits?" + new URLSearchParams({
        team: filters.team, season: filters.season, pivot: report.pivot,
      }) + "#results"}>Clear game filters</a>
    </>}
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={source.url}>ESPN schedule via SportsDataverse</a>
      <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify schedule</a>
      <a className={link} href={license}>CC BY 4.0</a>
    </div>
  </div>;
}

export default async function SplitsPage({ searchParams }: { searchParams: Promise<RestSearch> }) {
  const report = scoringSplits(await searchParams);
  const { filters, pivot, first, last, query } = report ?? scoringSplits({})!;
  return <div className="mx-auto max-w-6xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA scoring splits">Compare a team’s results before and from a chosen date.
      The archive includes playoff scores when available.</PageHeader>
    <form key={query().toString()} action="/data/splits#results" className={panel + " text-sm"}>
      {report && Object.entries(report.settings).map(([key,value])=><input key={key} type="hidden" name={key} value={value}/>)}
      {report && report.matched.basis !== "Opponent" && <input type="hidden" name="basis" value={report.matched.basis}/>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {keys.map(key => <label key={key} className={"grid min-w-0 gap-1" +
          (key === "season" || key === "side" ? "" : " max-sm:col-span-2")}>{labels[key]}
          <select name={key} className={input} defaultValue={filters[key]}>
            {splitFilters[key].map(o => <option key={o}>{o}</option>)}
          </select>
        </label>)}
        <label className="col-span-2 grid min-w-0 gap-1">Split date
          <input type="date" name="pivot" defaultValue={pivot.endsWith("-01-01") ? "" : pivot} className={input}/>
        </label>
      </div>
      <p>For {filters.season}, choose {first} to {last} or leave blank for January 1.
        Equal counts keep the closest matching games on both sides. Nearest options cap each equal sample.</p>
      <div className="flex gap-x-4">
        <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Compare periods</button>
        <a className={link} href="/data/splits">Reset</a>
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p id="results" role="alert">Choose different clubs, a valid date and listed trend settings. The form shows default settings.</p>}
  </div>;
}
