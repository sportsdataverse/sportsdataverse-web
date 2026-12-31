import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { sqlTeams } from "@lib/sqlTeams";
import { filters, teamRematches, type RematchSearch } from "@lib/teamRematches";

export const metadata = { title: "NBA rematches" };
const field = control + " min-w-0 min-h-11 max-sm:text-base";
const link = textLink + " inline-flex min-h-11 items-center";
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
const url = "/data/rematches?";
type Report = NonNullable<ReturnType<typeof teamRematches>>;
const record = (t: Report["total"]["prior"]) => [t.wins,t.losses,t.ties].join("–");
const labels = {
  season: "Season ending", prior: "Previous outcome", switch: "Home or away designation", side: "Rematch side",
  days: "Maximum calendar days", sequence: "Meeting sequence", order: "Sort pairs",
};

function Results({ report }: { report: Report }) {
  const { team, values, through, rows, total, byOpponent, query, source } = report;
  return <section id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{team.name} · {rows.length} of {report.available} rematches</h2>
    <p>{values.season} season through {through} · {values.opponent === "All" ? "All opponents" : "Against " + values.opponent}</p>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={url + query() + "#results"}>Link to this view</a>
      {values.opponent !== "All" && <>
        <a className={link} href={url + query({ opponent: "All" }) + "#results"}>Include all opponents</a>
        <a className={link} href={"/data/series?" + new URLSearchParams({ team: team.code, other: values.opponent,
          from: report.first, through }) + "#results"}>All meetings through {through}</a>
      </>}
    </div>
    {!rows.length ? <p>No rematches match these filters. Try a later date or include more opponents.</p> : <>
      <div className={panel}>
        <h3 className="text-lg font-bold">Mean margin change · {signed.format(total.swing!)} points</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["Previous games", total.prior],["Rematches", total.returns]] as const).map(([label,t]) =>
            <div key={label}><h4 className="font-semibold">{label}</h4>
              {record(t)} · {signed.format(t.margin!)} points per game</div>)}
        </div>
        <p>Better margin in {total.gains} of {rows.length} pairs. Records show wins, losses and ties.
          Positive changes favor {team.code}, even if they lost both games.</p>
        <p>Wins after a loss · {total.prior.losses ? total.recoveries + " of " + total.prior.losses : "No prior losses"}<br/>
          Wins after a win · {total.prior.wins ? total.repeats + " of " + total.prior.wins : "No prior wins"}</p>
      </div>
      <div className="flex flex-wrap gap-x-4">
        <a className={link} download href={"/data/rematches/results.csv?" + query()}>Download pairs CSV</a>
        <a className={link} download href={"/data/rematches/results.csv?" + query({ detail: "opponents" })}>Download opponents CSV</a>
      </div>
      <section className={panel} id="pairs">
        <h3 className="text-lg font-bold">Game pairs</h3>
        <p>Each heading shows the return date and change in point margin. Open a pair to see the scores with {team.code} first.</p>
        <div className="divide-y">
          {rows.map(r => <details key={r.game.ref}>
            <summary className="cursor-pointer py-3 leading-6">
              <strong>{r.game.date} · {r.opponent} · {signed.format(r.swing)} points</strong> · {r.prior} to {r.outcome}
            </summary>
            <p>Calendar days apart · {r.days} · Other {team.code} games between · {r.intervening}</p>
            {[r.before, r.game].map(g => <div key={g.ref} className="flex flex-wrap items-center gap-x-4">
              <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>{g.date}</a>
              <span>{g.side} · {g.scored}–{g.allowed} · Margin {signed.format(g.scored - g.allowed)}</span>
            </div>)}
            {values.opponent === "All" && <a className={link} href={url + query({ opponent: r.opponent }) + "#results"}>
              Focus on {r.opponent}</a>}
          </details>)}
        </div>
      </section>
      <section className={panel}>
        <h3 className="text-lg font-bold">Average change by opponent</h3>
        <p>Each rematch counts once. A single pair can determine an opponent’s average.</p>
        <SquareSeries metric="Mean change" label="code" rows={byOpponent.map(r =>
          ({ code: r.code, "Mean change": Number(r.swing!.toFixed(2)) }))}/>
        <ul className="grid gap-2 sm:grid-cols-2">
          {byOpponent.map(r => <li key={r.code}><a className={link} href={url + query({ opponent: r.code }) + "#results"}>
            {r.code} · {r.returns.count} {r.returns.count === 1 ? "pair" : "pairs"} · {signed.format(r.swing!)} points</a></li>)}
        </ul>
      </section>
    </>}
    <div className="flex flex-wrap items-center gap-x-4">ESPN via SportsDataverse
      <a className={link} href={source.url}>Season source CSV</a><a className={link} href={license}>CC BY 4.0</a>
    </div>
  </section>;
}

export default async function RematchesPage({ searchParams }: { searchParams: Promise<RematchSearch> }) {
  const report = teamRematches(await searchParams);
  const { values, first, end } = report ?? teamRematches({})!;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA rematches">
      Compare each return game with the previous meeting in the same season, including playoffs. In a series, the same game can end one pair and start another.
    </PageHeader>
    <form action="/data/rematches#results" key={JSON.stringify(values)} className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(["team","opponent"] as const).map(k => <label key={k} className="grid min-w-0 gap-1">{k === "team" ? "Team" : "Opponent"}
          <select name={k} className={field} defaultValue={values[k]}>
            {k === "opponent" && <option>All</option>}
            {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>)}
        {(Object.keys(filters) as (keyof typeof filters)[]).map(k =>
          <label key={k} className="grid min-w-0 gap-1">{labels[k]}
            <select name={k} className={field} defaultValue={values[k]}>
              {filters[k].map(v => <option key={v}>{v}</option>)}
            </select>
          </label>)}
        <label className="grid min-w-0 gap-1">Through date
          <input type="date" name="through" defaultValue={values.through} className={field}/>
        </label>
      </div>
      <p>Choose {first} to {end} for the displayed season or leave blank for its final date. Switching seasons may require clearing the date.</p>
      <p>Immediate means no other game for the selected team between meetings. Changed means the home and away designations switched. Pairs are formed before filtering.</p>
      <div className="flex flex-wrap gap-x-4">
        <button className={buttonVariants({ className: "min-h-11" })}>Compare rematches</button>
        <a className={link} href="/data/rematches">Reset</a>
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p id="results" role="alert">Choose distinct teams, listed filters and a date in the selected season. Default settings are shown.</p>}
  </div>;
}
