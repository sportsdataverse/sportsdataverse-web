import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { restFilters, restReport, restTotals, type RestSearch } from "@lib/restReport";
import { teamGames } from "@lib/sqlTeams";

export const metadata = { title: "NBA rest and workload" };

const link = textLink + " inline-flex min-h-11 items-center";
const signed = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, signDisplay: "exceptZero" });
const labels = {
  team: "Team", season: "Season ending", side: "Designation", opponent: "Opponent",
  rest: "Days off", edge: "Compared with opponent", load: "Busy stretches",
};
const keys = Object.keys(labels) as (keyof typeof labels)[];
const size = 10;
type Report = NonNullable<ReturnType<typeof restReport>>;

function Outcomes({ rows }: Pick<Report, "rows">) {
  return <table className="w-full max-w-xl text-right text-sm tabular-nums max-sm:text-xs max-sm:[&_th]:px-1 max-sm:[&_td]:px-1">
    <caption className="sr-only">Results by days off and rest advantage</caption>
    <thead><tr>
      <th scope="col" className="text-left">Sample</th>
      <th scope="col">Games</th><th className="whitespace-nowrap" scope="col">W–L–T</th><th scope="col">Avg margin</th>
    </tr></thead>
    <tbody>{[
      { label: "All matches", sample: rows },
      ...(["rest", "edge"] as const).flatMap(key => restFilters[key].map(value => ({
        label: value === "Unknown" ? (key === "rest" ? "No prior game" : "No comparison") : value,
        sample: rows.filter(g => g[key] === value),
      }))),
    ].map(({ label, sample }) => {
      if (!sample.length) return null;
      const s = restTotals(sample);
      return <tr key={label} className="border-t">
        <th className="py-2 text-left font-medium" scope="row">{label}</th>
        <td>{s.games}</td><td className="whitespace-nowrap">{s.wins}–{s.losses}–{s.ties}</td><td>{signed.format(s.mean!)}</td>
      </tr>;
    })}</tbody>
  </table>;
}

function Comparison({report}:{report:Report}) {
  const { pairs, total, transitions, missing } = report.comparison;
  return <section id="pairs" className={panel+" scroll-mt-24 text-sm tabular-nums"}>
    <h2 className="text-xl font-bold">Change since the previous game</h2>
    <p>{pairs.length} pairs · {missing} without a prior game. Filters apply only to the second game.
      The first is the immediately preceding team game in the season. Pairs can overlap.
      Score changes alone cannot establish an effect of rest.</p>
    {total.change !== null && <>
      <p>Mean margin change {signed.format(total.change)} · Scoring change {signed.format(total.scoring!)} ·
        {" "}Reduction in points allowed {signed.format(total.defending!)}</p>
      <p>{total.improved} improved · {total.flat} unchanged · {total.count-total.improved-total.flat} declined ·
        {" "}{total.rebounds} loss to win · {total.reversals} win to loss</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {transitions.map(t=><li key={t.label} className="border-l-2 pl-3">
          <strong>{t.label} · {t.count} pairs</strong>
          <p>Mean change {signed.format(t.change!)} · {t.improved} improved</p>
        </li>)}
      </ul>
      <details>
        <summary className="cursor-pointer py-3">Inspect paired games</summary>
        <ol className="divide-y overflow-y-auto max-h-80" tabIndex={0} aria-label="Previous and selected games">
          {pairs.map(p=><li key={p.game.ref} className="py-2">
            <p>{p.transition} · Days off {p.game.daysOff} · {p.outcome} · Change {signed.format(p.change)}</p>
            <div className="flex flex-wrap gap-x-3">
              {[p.before,p.game].map(g=><a key={g.ref} className={link} href={"/data/lookup?record="+g.ref+"#record"}>
                {g.date} vs. {g.opponent} · {g.points}–{g.allowed}
              </a>)}
            </div>
          </li>)}
        </ol>
      </details>
      <a className={link} download href={"/data/rest/games.csv?"+report.params+"&detail=pairs"}>Download paired games CSV</a>
    </>}
  </section>;
}

function ReportView({ report, page }: { report: Report; page: number }) {
  const { team, params, rows, total, peak, source } = report;
  const href = (number: number) => "/data/rest?" + params + (number > 1 ? "&page=" + number : "") + "#games";
  const filters = keys.filter(k => k !== "season" && k !== "team").map(k => params.get(k)).filter(Boolean);
  const pages = Math.ceil(rows.length / size);
  return <>
    <section id="report" tabIndex={-1} className={panel + " scroll-mt-24"}>
      <h2 className="text-xl font-bold">{team} · {source.year}</h2>
      {filters.length > 0 && <p className="text-sm font-medium text-primary">{filters.join(" · ")}</p>}
      <p>{rows.length} of {total} completed games match, including playoffs when present.</p>
      <div className="flex flex-wrap gap-x-5 text-sm">
        {peak && <>
          <a className={link} href="#games">View game log</a>
          <a className={link} download href={"/data/rest/games.csv?" + params}>Download filtered CSV</a>
        </>}
        <a className={link} href={"/data/rest?" + params + "#report"}>Link to report</a>
        <a className={link} href={teamGames(source.year + ".csv", team) + "#results"}>Full schedule</a>
        <a className={link} href={"/data/streaks?" + new URLSearchParams({ season: String(source.year), team, outcome: "Both", min: "1" })}>Season streaks</a>
      </div>
      {peak ? <>
        <Outcomes rows={rows}/>
        <p className="text-sm text-muted-foreground">Wins, losses and ties by days off and by rest relative to the opponent.
          Each game contributes once to each breakdown. The records describe this sample and cannot establish an effect of rest.</p>
        <p>Back-to-backs · {rows.filter(g => g.daysOff === 0).length} with no day off.<br/>
          Peak seven-day count · {peak.inSeven} through {peak.date}, counting every opponent.</p>
      </> : <a href={"/data/rest?" + new URLSearchParams({ team, season: String(source.year) }) + "#report"} className={link}>Clear game filters</a>}
    </section>
    {!!rows.length && <Comparison report={report}/>}
    {peak && <section id="games" tabIndex={-1} className={panel + " scroll-mt-24 text-sm"}>
      <h2 className="text-xl font-bold">Game log</h2>
      <p>All intervals use the complete season before filtering. Days off are full calendar days between completed games.
        The opener has unknown rest. Rolling counts include the current game. Home and away are schedule designations, even at neutral sites.</p>
      <ol className="divide-y">{rows.slice((page - 1) * size, page * size).map(g =>
        <li key={g.ref} className="py-2 tabular-nums">
          <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>{g.date} · {g.side} vs. {g.opponent}</a>
          <p>{team} {g.points}–{g.allowed} · Margin {signed.format(g.margin)} · {g.run} consecutive {g.side.toLowerCase()}</p>
          <p>Days off · Team {g.daysOff ?? "unknown"} · Opponent {g.opponentDaysOff ?? "unknown"}
            {g.diff !== null && " · Difference " + signed.format(g.diff)}</p>
          <p>Games in 4, 6 and 7 days · {g.inFour}, {g.inSix}, {g.inSeven}</p>
        </li>)}</ol>
      <nav aria-label="Game pages" className="flex flex-wrap items-center gap-x-5">
        {page > 1 && <a className={link} href={href(page - 1)}>Previous</a>}
        Page {page} of {pages}
        {page < pages && <a className={link} href={href(page + 1)}>Next</a>}
        <a className={link} href={href(page)}>Link to this page</a>
      </nav>
    </section>}
    <div className="flex flex-wrap items-center gap-x-4 text-sm">
      <a className={link} href={source.url}>ESPN schedule via SportsDataverse</a>
      <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify CSV</a>
      <a className={link} href={license}>CC BY 4.0</a>
    </div>
  </>;
}

export default async function RestPage({ searchParams }: { searchParams: Promise<RestSearch> }) {
  const search = await searchParams;
  const report = restReport(search);
  const page = Math.min(Math.ceil((report?.rows.length || 1) / size),
    typeof search.page === "string" && /^[1-9]\d{0,2}$/.test(search.page) ? Number(search.page) : 1);
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA rest and workload">Compare game outcomes by days off and schedule density. Choose a team and season, then narrow the sample.</PageHeader>
    <form action="/data/rest#report" method="get" key={report?.params.toString()}
      className={panel + " text-sm"}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {keys.map(key => <label key={key} className={"grid min-w-0 gap-1" +
          (key === "side" || key === "season" ? "" : "max-sm:col-span-2")}>{labels[key]}
          <select className={control + " min-h-11 min-w-0 max-sm:text-base"} name={key}
            defaultValue={report?.params.get(key) ?? ""}>
            {key !== "team" && key !== "season" && <option value="">All</option>}
            {restFilters[key].map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>)}
      </div>
      <div className="flex flex-wrap gap-x-4">
        <button className={buttonVariants({ className: "min-h-11" })} type="submit">Show report</button>
        <a className={link} href="/data/rest">Reset</a>
      </div>
    </form>
    {report ? <ReportView report={report} page={page}/> :
      <p id="report" role="alert">Choose a listed season and two different teams, or leave opponent on All.</p>}
  </div>;
}
