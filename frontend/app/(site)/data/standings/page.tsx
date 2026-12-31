import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { sqlTeams, teamGames } from "@lib/sqlTeams";
import { goals, minimums, samples, standings, years } from "@lib/standings";

export const metadata = { title: "NBA standings by date" };
const action = textLink + " inline-flex min-h-11 items-center";
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 1 });
const pct = (rate: number) => (rate * 100).toFixed(1);
type Report = NonNullable<ReturnType<typeof standings>>;

function Focus({ report }: { report: Report }) {
  const { focus: f, selected, week, recent, prior, min, source } = report;
  return <section className={panel + " text-sm tabular-nums"}>
    <h3 className="text-xl font-bold">{f.name} · {selected ? "#" + selected.rank : "Unranked"}</h3>
    <div className="grid gap-3 md:grid-cols-2">
      <div className="space-y-2">
        <p>{f.count} games · {f.wins} wins · {f.losses} losses · {f.ties} ties</p>
        {!selected && <p>Below the {min}-game minimum.</p>}
        {f.count > 0 && <p>{f.scored} points for · {f.allowed} against<br/>
          Average margin {signed.format(f.margin!)} points per game</p>}
        <p>Previous rank on {prior} · {selected?.priorRank ? "#" + selected.priorRank : "No comparison"}</p>
        {f.last && <a className={action} href={"/data/lookup?record=" + f.last.ref + "#record"}>
          Last result · {f.last.date} vs. {f.last.opponent} · {f.last.scored}–{f.last.allowed}</a>}
      </div>
      <div className="space-y-2">
        <p>Last seven days · {recent.wins} wins · {recent.losses} losses · {recent.ties} ties</p>
        {week.length ? <SquareSeries metric="Point margin" label="game" rows={week.map(g => ({
          game: g.date.slice(5) + " vs " + g.opponent, "Point margin": g.scored - g.allowed,
        }))}/> : <p>No matching games in this week.</p>}
        <a className={action} href={teamGames(source.year + ".csv", f.name) + "#results"}>Full season game log</a>
      </div>
    </div>
  </section>;
}

function Target({ report }: { report:Report }) {
  const { line, goal, focus, query } = report;
  const entry = line?.entries.find(r=>r.code===focus.code);
  return <section className={panel + " scroll-mt-24 text-sm tabular-nums"} id="line">
    <h3 className="text-xl font-bold">Top {goal} cutoff</h3>
    {!line ? <p>Fewer than {goal} teams qualify. Choose a smaller target or a later date.</p> : <>
      <p>Win rate at position {goal} · {pct(line.rate)}% · {line.above} above · {line.at} tied at the line</p>
      <p>Each scenario changes one team only. The target rate and other records stay fixed.
        Ties count half. These comparisons ignore remaining schedules and playoff rules.</p>
      {entry ? <div>
        <strong>{entry.code} · {entry.status} · {signed.format(entry.gap_pp)} percentage points</strong>
        <p>{entry.status==="Below" ? entry.wins_needed===null ? "No finite run can reach a perfect record." :
          "Straight wins needed to reach the rate · " + entry.wins_needed :
          "Straight losses possible while still meeting the rate · " + (entry.losses_tolerated ?? "unlimited")}</p>
        <p>Rank after one win · #{entry.rank_after_win} · After one loss · #{entry.rank_after_loss}</p>
      </div> : <p>{focus.code} needs more qualifying games for a scenario.</p>}
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Compare qualifying teams</summary>
        <ol>{line.entries.map(r=><li key={r.code}>
          <a className={action} href={"/data/standings?" + query({team:r.code}) + "#line"}>
            {r.code} · {r.status} · Win #{r.rank_after_win} · Loss #{r.rank_after_loss}
          </a>
        </li>)}</ol>
      </details>
      <a className={action} download href={"/data/standings/table.csv?" + query() + "&detail=line"}>Download cutoff scenarios CSV</a>
    </>}
  </section>;
}

function Table({ report }: { report: Report }) {
  const { rows, focus, query } = report;
  if (!rows.length) return <p>No team qualifies.
    {" "}<a href={"/data/standings?" + query({ min: "1", through: report.end }) + "#results"} className={action}>
      Use the full season with one game minimum</a></p>;
  return <>
    <p className="text-sm">Select a team code to inspect its scores. Change shows places gained since {report.prior}.
      A dash means there is no qualifying comparison.</p>
    <table className="w-full text-right text-sm tabular-nums max-sm:text-xs max-sm:[&_th]:px-1 max-sm:[&_td]:px-1">
      <caption className="sr-only">Archive ranks through {report.through} by win percentage</caption>
      <thead><tr>{["Rank", "Team", "W–L–T", "Win %", "Change"].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.code} className={"border-t" + (focus.code === r.code ? " bg-muted font-bold" : "")}>
        <td>{r.rank}</td>
        <th scope="row"><a className={action + " min-w-11 justify-center"} aria-current={focus.code === r.code ? "true" : undefined}
          title={r.name} href={"/data/standings?" + query({ team: r.code }) + "#results"}>{r.code}</a></th>
        <td className="whitespace-nowrap">{r.wins}–{r.losses}–{r.ties}</td>
        <td>{pct(r.rate!)}</td><td>{r.change === null ? "—" : signed.format(r.change)}</td>
      </tr>)}</tbody>
    </table>
  </>;
}

export default async function StandingsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const report = standings(search);
  const season = years.includes(String(search.season)) ? String(search.season) : "2025";
  const { through, end, first, sample, min, focus, rows, query, source, previous, next } = report ?? standings({ season })!;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="NBA standings by date">Rebuild rankings from archived club scores, including cup games and playoffs when present.
      These rankings differ from official regular-season standings.</PageHeader>
    <form action="/data/standings#results" key={query().toString()} className={panel + " text-sm"}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <label className="grid min-w-0 gap-1 max-sm:col-span-2">Season ending
          <select name="season" defaultValue={source.year} className={input}>{years.map(y => <option key={y}>{y}</option>)}</select>
        </label>
        <label className="grid min-w-0 gap-1 max-sm:col-span-2">Through date
          <input name="through" type="date" className={input} defaultValue={through === end ? "" : through}/>
        </label>
        <label className="grid min-w-0 gap-1">Games
          <select name="sample" defaultValue={sample} className={input}>{samples.map(v => <option key={v}>{v}</option>)}</select>
        </label>
        <label className="grid min-w-0 gap-1">Minimum games
          <select name="min" defaultValue={min} className={input}>{minimums.map(v => <option key={v}>{v}</option>)}</select>
        </label>
        <label className="grid min-w-0 gap-1 max-lg:col-span-2">Focus team
          <select name="team" defaultValue={focus.code} className={input}>
            {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>
      </div>
      <label className="grid gap-1">Target position
        <select name="goal" defaultValue={report?.goal ?? "5"} className={input}>
          {goals.map(g=><option key={g}>{g}</option>)}
        </select>
      </label>
      <p>Choose a date from {first} to {end} for {source.year}. Leave it blank to include the entire selected season.
        “Within 5” includes games decided by up to five points.</p>
      <div className="flex gap-x-4">
        <button className={buttonVariants({ className: "min-h-11" })} type="submit">Show standings</button>
        <a className={action} href="/data/standings">Reset</a>
      </div>
    </form>
    {!report ? <p id="results" role="alert">Choose a listed season and an available date. The form shows defaults for {source.year}.</p> :
      <div id="results" tabIndex={-1} className="scroll-mt-24 space-y-4">
        <h2 className="text-xl font-bold">Through {through} · {sample} · {rows.length} {rows.length === 1 ? "team qualifies" : "teams qualify"}</h2>
        <nav className="flex flex-wrap gap-x-4 text-sm" aria-label="Standings dates">
          {previous && <a className={action} href={"/data/standings?" + query({ through: first }) + "#results"}>Opening day</a>}
          {previous && <a className={action} href={"/data/standings?" + query({ through: previous }) + "#results"}>Previous game day</a>}
          {next && <a className={action} href={"/data/standings?" + query({ through: next }) + "#results"}>Next game day</a>}
          {next && <a className={action} href={"/data/standings?" + query({ through: end }) + "#results"}>Final day</a>}
        </nav>
        <Focus report={report}/>
        <Target report={report}/>
        <a className={action} href={"/data/standings/flips?" + new URLSearchParams({ ...Object.fromEntries(query()), sample:"All" })}>Test close-game reversals across all games</a>
        <div className="flex flex-wrap gap-x-5 text-sm">
          {rows.length > 0 && <a className={action} download href={"/data/standings/table.csv?" + query()}>Download standings CSV</a>}
          <a className={action} href={"/data/standings?" + query() + "#results"}>Link to standings</a>
          <a className={action} href={"/data/history?" + query() + "#results"}>Trace rank history</a>
          <a className={action} href={"/data/opponents?" + new URLSearchParams({
            season: String(source.year), team: focus.code, through, sample,
          })}>Compare common opponents</a>
        </div>
        <p className="text-sm">Win percentage counts a tie as half a win. Equal rates share rank before rounding.
          Home and away follow schedule designations, including neutral sites. All dates include the cutoff.</p>
        <Table report={report}/>
        <div className="flex flex-wrap gap-x-4 text-sm">
          <a className={action} href={source.url}>ESPN schedule via SportsDataverse</a>
          <a className={action} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify schedule</a>
          <a className={action} href={license}>CC BY 4.0</a>
        </div>
      </div>}
  </div>;
}
