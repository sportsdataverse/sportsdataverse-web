import OpponentPairs from "@components/site/OpponentPairs";
import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { marginSensitivity, commonOpponents, minimums, orders, type OpponentSearch } from "@lib/commonOpponents";
import { license } from "@lib/publicData";
import { sqlTeams } from "@lib/sqlTeams";
import { samples, years, type Line } from "@lib/standings";

export const metadata = { title: "NBA common opponents" };
const link = textLink + " inline-flex min-h-11 items-center";
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const signed = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
type Report = NonNullable<ReturnType<typeof commonOpponents>>;
const record = (s: Report["one"]) => [s.wins, s.losses, s.ties].join("–");

function Games({ games }: { games: Line[] }) {
  return <ol className="divide-y">{games.map(g => <li key={g.ref}>
    <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>
      {g.date} · {g.code} {g.side.toLowerCase()} vs. {g.opponent} · {g.scored}–{g.allowed}
    </a>
  </li>)}</ol>;
}

function Evidence({ report }: { report: Report }) {
  const { first, second, selected: r, query } = report;
  if (!r) return null;
  return <section id="evidence" tabIndex={-1} className={panel + " scroll-mt-24 text-sm tabular-nums"}>
    <h2 className="text-xl font-bold">Against {r.name}</h2>
    <p>Average margin gap {signed.format(r.gap)} points per game · {first.code} minus {second.code}</p>
    <div className="grid gap-4 md:grid-cols-2">
      {[{ club: first, totals: r.one, games: r.a }, { club: second, totals: r.two, games: r.b }].map(({ club, totals, games }) => {
        return <div key={club.code}>
          <h3 className="font-bold">{club.name} · {record(totals)}</h3>
          <p>{totals.scored} points for · {totals.allowed} against · Mean margin {signed.format(totals.margin!)}</p>
          <Games games={games}/>
        </div>;
      })}
    </div>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={"/data/opponents?" + query({ pick: r.code }) + "#evidence"}>Link to matchup</a>
      <a className={link} href="#opponents">Back to opponents</a>
    </div>
  </section>;
}

function Sensitivity({ report }: { report: Report }) {
  const checks = marginSensitivity(report);
  const picked = checks.find(d=>d.opponent===report.selected?.code);
  if (!picked) return <p>Two or more shared opponents are needed to test how much each one matters.</p>;
  const linkTo = (code:string) => "/data/opponents?" + report.query({pick:code}) + "#sensitivity";
  const range = checks.map(d=>d.equal_gap);
  const { first, second } = report;
  return <section id="sensitivity" tabIndex={-1} className={panel + " scroll-mt-24"}>
    <h2 className="text-xl font-bold">How much does one opponent matter?</h2>
    <p>Remove each shared opponent in turn. The remaining {checks.length-1} opponents give an equally weighted
      gap from {signed.format(Math.min(...range))} to {signed.format(Math.max(...range))} points per game.
      Positive gaps favor {first.code}.</p>
    <p>Across {checks.length} omissions the leading side or tie changes {checks.filter(c=>c.equal_edge_changed).length} times by opponent
      and {checks.filter(c=>c.pooled_edge_changed).length} times by game. Gaps under 0.005 in either direction count as even.</p>
    <a className={link} href={linkTo(checks[0].opponent)}>Largest shift by opponent · {checks[0].opponent}</a>
    <div className="space-y-2 rounded-md bg-muted p-3">
      <h3 className="font-bold">Without {picked.opponent}</h3>
      <p>Remaining games · {first.code} {picked.first_games} · {second.code} {picked.second_games}</p>
      <p>By opponent · {signed.format(picked.equal_gap)} ({picked.equal_edge}) · Change {signed.format(picked.equal_change)}</p>
      <p>By game · {signed.format(picked.pooled_gap)} ({picked.pooled_edge}) · Change {signed.format(picked.pooled_change)}</p>
      <a className={link} href="#evidence">See omitted {picked.opponent} games</a>
    </div>
    <details>
      <summary className="cursor-pointer py-3 font-semibold">Compare all omissions</summary>
      <p>Ordered by absolute change in the equally weighted gap. Choose an opponent to inspect the remaining sample.</p>
      <ol className="divide-y">{checks.map(d=><li key={d.opponent}>
        <a className={link} aria-current={d===picked ? "true":undefined} href={linkTo(d.opponent)}>
          Omit {d.opponent} · Change {signed.format(d.equal_change)} · Edge {d.equal_edge}
        </a>
      </li>)}</ol>
    </details>
    <a className={link} download href={"/data/opponents/results.csv?"+report.query({detail:"sensitivity"})}>Download sensitivity CSV</a>
  </section>;
}

function Comparison({ report }: { report: Report }) {
  const { first, second, through, sample, rows, selected, query, one, two, equal, pooled, direct, head } = report;
  return <div id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{first.code} vs. {second.code} · Through {through}</h2>
    <p>{rows.length} shared {rows.length === 1 ? "opponent" : "opponents"} · {sample} · Minimum {report.min} each</p>
    {rows.length > 0 ? <div className={panel}>
      <div className="grid gap-3 sm:grid-cols-2">
        {[{ club: first, totals: one }, { club: second, totals: two }].map(({ club, totals }) =>
          <div key={club.code}><h3 className="font-bold">{club.name}</h3>
            <p>{totals.count} games · {record(totals)} · Mean margin {signed.format(totals.margin!)}</p>
          </div>)}
      </div>
      <p><strong>Equal weight per opponent · {signed.format(equal!)}</strong><br/>
        Equal weight per game · {signed.format(pooled!)}</p>
      <p>Each number compares average scoring margins in points per game, {first.code} minus {second.code}.
        The first averages opponent gaps. The second uses each team’s combined game log, so frequent matchups count more.</p>
    </div> : <p>No shared opponents qualify.
      {" "}<a className={link} href={"/data/opponents?" + query({ min: "1", sample: "All", through: report.end }) + "#results"}>
        Compare all season games</a></p>}
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={"/data/opponents?" + query({ team: second.code, other: first.code }) + "#results"}>Swap teams</a>
      <a className={link} href={"/data/opponents?" + query() + "#results"}>Link to comparison</a>
      {rows.length > 0 && <a className={link} download href={"/data/opponents/results.csv?" + query()}>Download opponents CSV</a>}
      {(rows.length > 0 || head.length > 0) &&
        <a className={link} download href={"/data/opponents/results.csv?" + query({ detail: "games" })}>Download game evidence CSV</a>}
    </div>
    <details className={panel}>
      <summary className="cursor-pointer py-3 font-semibold">Head-to-head · {head.length} games · {first.code} {record(direct)}</summary>
      <p>All direct meetings through {through}, shown once from {first.code}’s perspective.
        These games are separate from the common sample, regardless of filters.</p>
      <a className={link} href={"/data/series?" + new URLSearchParams({ team: first.code, other: second.code, through }) + "#results"}>Series history through {through}</a>
      <Games games={head}/>
    </details>
    {selected && <>
      <OpponentPairs report={report}/>
      <Sensitivity report={report}/>
      <section id="opponents" tabIndex={-1} className="scroll-mt-24 space-y-3">
        <h2 className="text-xl font-bold">Opponent records</h2>
        <p>Wins, losses and ties. A positive gap favors {first.code}. Select a club for scores and sources.</p>
        <details>
          <summary className="cursor-pointer py-3 font-semibold">Plot average margin gaps</summary>
          <SquareSeries metric="Gap" label="team" rows={rows.map(r => ({ team: r.code, Gap: Number(r.gap.toFixed(2)) }))}/>
        </details>
        <table className="w-full max-w-2xl text-right max-sm:text-xs max-sm:[&_td]:px-1 max-sm:[&_th]:px-1">
          <caption className="sr-only">Records against each common opponent and margin gap</caption>
          <thead><tr>{["Club", first.code, second.code, "Gap"].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{rows.map(r => <tr key={r.code} className={"border-t" + (r === selected ? " font-bold bg-muted" : "")}>
            <th scope="row"><a className={link + " min-w-11 justify-center"} title={r.name} aria-current={r === selected ? "true" : undefined}
              href={"/data/opponents?" + query({ pick: r.code }) + "#evidence"}>{r.code}</a></th>
            <td>{record(r.one)}</td><td>{record(r.two)}</td><td>{signed.format(r.gap)}</td>
          </tr>)}</tbody>
        </table>
      </section>
      <Evidence report={report}/>
    </>}
  </div>;
}

export default async function OpponentsPage({ searchParams }: { searchParams: Promise<OpponentSearch> }) {
  const report = commonOpponents(await searchParams);
  const { first, second, through, start, end, sample, source, min, order, query } = report ?? commonOpponents({})!;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA common opponents">Compare two clubs against the same opponents in archived games, including playoffs.
      Different schedules and sample sizes can affect the results.</PageHeader>
    <form key={query().toString()} action="/data/opponents#results" className={panel + " text-sm"}>
      {report && Object.entries(report.rules).map(([key,value]) =>
        <input key={key} type="hidden" name={key} value={key === "from" ? "" : value}/>)}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[{ club: first, key: "team", label: "First team" }, { club: second, key: "other", label: "Second team" }].map(({ club, key, label }) =>
          <label key={key} className="grid min-w-0 gap-1 max-sm:col-span-2">{label}
            <select className={input} name={key} defaultValue={club.code}>
              {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
            </select>
          </label>)}
        <label className="grid min-w-0 gap-1 max-sm:col-span-2">Season ending
          <select name="season" defaultValue={source.year} className={input}>{years.map(y => <option key={y}>{y}</option>)}</select>
        </label>
        <label className="grid min-w-0 gap-1 max-sm:col-span-2">Through date
          <input name="through" type="date" defaultValue={through === end ? "" : through} className={input}/>
        </label>
        <label className="grid min-w-0 gap-1">Games
          <select name="sample" defaultValue={sample} className={input}>{samples.map(s => <option key={s}>{s}</option>)}</select>
        </label>
        <label className="grid min-w-0 gap-1">Minimum each
          <select name="min" defaultValue={min} className={input}>{minimums.map(n => <option key={n}>{n}</option>)}</select>
        </label>
        <label className="col-span-2 grid min-w-0 gap-1">Order by
          <select name="order" defaultValue={order} className={input}>{orders.map(o => <option key={o}>{o}</option>)}</select>
        </label>
      </div>
      <p>Each club must meet the game minimum against the same opponent. “Within 5” means a final margin of five points or fewer.
        Choose {start} to {end} for {source.year}, or clear the date for a full season. A new comparison resets the pairing start date.</p>
      <div className="flex gap-x-4">
        <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Compare teams</button>
        <a className={link} href="/data/opponents">Reset</a>
      </div>
    </form>
    {report ? <>
      <Comparison report={report}/>
      <div className="flex flex-wrap gap-x-4 text-sm">
        <a className={link} href={source.url}>ESPN schedule via SportsDataverse</a>
        <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify schedule</a>
        <a className={link} href={license}>CC BY 4.0</a>
      </div>
    </> : <p id="results" role="alert">Choose two different teams, valid season dates and listed filters. Pairing allows 0 to 366 days. The form shows default settings.</p>}
  </div>;
}
