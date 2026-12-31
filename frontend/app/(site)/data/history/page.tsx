import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { checkpoints, goals, rankHistory } from "@lib/rankHistory";
import { minimums, samples, years } from "@lib/standings";
import { sqlTeams } from "@lib/sqlTeams";

export const metadata = { title: "NBA standings history" };
const link = textLink + " inline-flex min-h-11 items-center";
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const movement = (n: number | null) => n === null ? "No comparison" : n > 0 ? "+" + n : String(n);

type History = NonNullable<ReturnType<typeof rankHistory>>;
function Progress({ history: h }: { history: History }) {
  const { goal, progress, current, query } = h;
  const { runs, qualified, met, current:run, longestInside, longestOutside } = progress;
  const href = (date:string) => "/data/history?"+query(date)+"#results";
  const file = query(current.date);
  file.set("detail","runs");
  return <section className={panel} aria-label="Rank target history">
    <h3 className="text-lg font-bold">Rank {goal} or better through {current.date}</h3>
    <p>Shared ranks count. Only qualifying checkpoints through the selected date enter these runs.
      An idle date means no matching game at that checkpoint.</p>
    {!qualified ? <p>No qualifying dates yet.</p> : <>
      <p>{met} of {qualified} ranked checkpoints met the goal · {(met*100/qualified).toFixed(1)}%</p>
      {run && <p>Current run · {run.count} {run.inside ? "meeting" : "below"} target since {run.start}</p>}
      <div className="flex flex-wrap gap-x-5">
        {longestInside && <a className={link} href={href(longestInside.finish)}>Longest at target · {longestInside.count}</a>}
        {longestOutside && <a className={link} href={href(longestOutside.finish)}>Longest below target · {longestOutside.count}</a>}
      </div>
      <details>
        <summary className="cursor-pointer py-3">Inspect {runs.length} runs</summary>
        <ol className="divide-y">{runs.map(r=><li key={r.start} className="py-2">
          <strong>{r.inside ? "Met" : "Below"} · {r.count} checkpoints</strong>
          <p>Best rank {r.best} · Worst rank {r.worst} · Idle {r.idle} · Shared rank {r.shared}</p>
          <a className={link} href={href(r.start)}>Start {r.start}</a> · <a className={link} href={href(r.finish)}>End {r.finish}</a>
        </li>)}</ol>
      </details>
      <a download className={link} href={"/data/history/records.csv?"+file}>Download rank runs CSV</a>
    </>}
  </section>;
}

function Results({ history: h }: { history: History }) {
  const { current: r, report, query, ranked, rows } = h;
  const { source, focus, through, sample, min } = report;
  if (!r) return <p id="results">No matching dates. <a className={link}
    href={"/data/history?" + report.query() + "#results"}>Show league dates</a></p>;
  const href = (date: string) => "/data/history?" + query(date) + "#results";
  const standings = report.query({ through: r.date });
  return <div id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <section className={panel}>
      <h2 className="text-xl font-bold">{focus.code} · {r.date} · {r.rank ? "Rank " + r.rank : "Unranked"}</h2>
      <p>{r.team.count} games · {r.team.wins} wins · {r.team.losses} losses · {r.team.ties} ties
        {r.team.rate !== null && " · " + (100 * r.team.rate).toFixed(1) + "% wins"}</p>
      <p>{r.eligible} qualifying teams · {r.rank ? "Places gained since previous checkpoint · " + movement(r.change) :
        "Below the " + min + "-game minimum."}</p>
      {!!r.tied.length && <p>Shared rank with {r.tied.join(", ")}</p>}
      {h.results.length ? h.results.map(g => <a key={g.ref} className={link} href={"/data/lookup?record=" + g.ref + "#record"}>
        {g.side} vs. {g.opponent} · {g.scored}–{g.allowed}</a>) :
        <p>No matching game on this date. Other teams can still move in the standings.</p>}
      <nav className="flex flex-wrap gap-x-5" aria-label="Checkpoint dates">
        {h.prior && <a className={link} href={href(h.prior.date)}>Previous checkpoint</a>}
        {h.next && <a className={link} href={href(h.next.date)}>Next checkpoint</a>}
        {h.next && <a className={link} href={href(rows.at(-1)!.date)}>Latest</a>}
        <a className={link} href={"/data/standings?" + standings + "#results"}>Full standings</a>
        <a className={link} href={href(r.date)}>Link to this date</a>
      </nav>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">{focus.name} through {through}</h2>
      <p>Ranked at {ranked.length} of {rows.length} checkpoints · {sample} · {h.cadence}</p>
      {ranked.length ? <>
        <div className="flex flex-wrap gap-x-5">
          <a className={link} href={href(ranked[0].date)}>First qualifying date</a>
          {h.best && <a className={link} href={href(h.best.date)}>Best rank · {h.best.rank}</a>}
          {h.worst && <a className={link} href={href(h.worst.date)}>Worst rank · {h.worst.rank}</a>}
          {h.gain && <a className={link} href={href(h.gain.date)}>Biggest rise · {movement(h.gain.change)}</a>}
          {h.drop && <a className={link} href={href(h.drop.date)}>Biggest fall · {movement(h.drop.change)}</a>}
        </div>
        <p>Highlights cover the full selection through {through}. Repeated extremes open the most recent date.</p>
      </> : <a className={link} href={"/data/history?" + report.query({ min: "1", through: report.end }) + "#results"}>
        Try the full season with a one-game minimum</a>}
      <h3 className="font-bold">Last {h.recent.length} checkpoints through {r.date}</h3>
      <SquareSeries label="date" metric="Rank" rows={h.recent.filter(d => d.rank !== null).map(d => ({ date: d.date, Rank: d.rank }))}/>
      <p>Lower ranks are better. Unranked dates have no mark. Select a date to inspect it.</p>
      <ol className="divide-y">{h.recent.map(d => <li className="flex flex-wrap items-center justify-between gap-x-3" key={d.date}>
        <a className={link} aria-current={r === d ? "date" : undefined} href={href(d.date)}>{d.date}</a>
        <span>{d.rank ? "#" + d.rank + " of " + d.eligible : "Unranked"} · {movement(d.change)}</span>
      </li>)}</ol>
      <div className="flex flex-wrap gap-x-5">
        <a download className={link} href={"/data/history/records.csv?" + query()}>Download full history CSV</a>
        {r.eligible > 0 && <a download className={link} href={"/data/standings/table.csv?" + standings}>Download selected standings CSV</a>}
      </div>
    </section>
    <Progress history={h}/>
    <div className="flex flex-wrap gap-x-5">
      <a className={link} href={source.url}>ESPN schedule via SportsDataverse</a>
      <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify schedule</a>
      <a className={link} href={license}>CC BY 4.0</a>
    </div>
  </div>;
}

export default async function HistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const history = rankHistory(await searchParams);
  const { report, cadence, goal } = history ?? rankHistory({})!;
  const { source, sample, min, focus, through, end } = report;
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="NBA standings history">
      Trace a team’s rank across archived game dates. These reconstructed records include cup games and playoffs when available.
    </PageHeader>
    <form action="/data/history#results" key={report.query() + cadence + goal} className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid min-w-0 gap-1">Team
          <select className={input} name="team" defaultValue={focus.code}>
            {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>
        {[
          { name: "season", label: "Season ending", value: String(source.year), options: years },
          { name: "sample", label: "Games", value: sample, options: samples },
          { name: "min", label: "Minimum games", value: min, options: minimums },
          { name: "goal", label: "Rank target", value: goal, options: goals },
          { name: "cadence", label: "Checkpoints", value: cadence, options: checkpoints },
        ].map(f => <label key={f.name} className="grid min-w-0 gap-1">{f.label}
          <select className={input} name={f.name} defaultValue={f.value}>{f.options.map(v => <option key={v}>{v}</option>)}</select>
        </label>)}
        <label className="grid min-w-0 gap-1">Through date
          <input name="through" type="date" className={input} defaultValue={through === end ? "" : through}/>
        </label>
      </div>
      <p>Leave the date blank for the full archive. Team dates count matching games only. Month ends use the last available league date up to the cutoff.</p>
      <p>Each rank uses the cumulative winning percentage across qualifying clubs. A tie counts as half a win. Identical rates share rank before rounding.</p>
      <div className="flex gap-4">
        <button className={buttonVariants({ className: "min-h-11" })}>Show history</button>
        <a className={link} href="/data/history">Reset</a>
      </div>
    </form>
    {history ? <Results history={history}/> : <p id="results" role="alert">Choose a valid season, date and checkpoint. The form shows defaults.</p>}
  </div>;
}
