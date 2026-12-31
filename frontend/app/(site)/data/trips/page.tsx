import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { sqlTeams } from "@lib/sqlTeams";
import { teamTrips, tripFilters, type TripSearch } from "@lib/teamTrips";

export const metadata = { title: "NBA road trips and homestands" };
const field = control + " min-w-0 min-h-11 max-sm:text-base";
const plural = (n: number, word: string) => n + " " + word + (n === 1 ? "" : "s");
const link = textLink + " inline-flex min-h-11 items-center";
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
type Report = NonNullable<ReturnType<typeof teamTrips>>;
const record = (t: Report["total"]) => [t.wins, t.losses, t.ties].join("–");
const labels = {
  season: "Season ending", side: "Designation", min: "Minimum games per run",
  pause: "Split after days off", order: "Sort runs",
  position: "Compare opener with game",
};

function PairReport({ report }: { report: Report }) {
  const { paired, starts, later, filters, query } = report;
  const label = filters.position === "Last observed" ? "Last observed" : "Game " + filters.position;
  return <section className={panel} aria-labelledby="pairs">
    <h3 id="pairs" className="text-lg font-bold scroll-mt-24">Opener comparison</h3>
    <p>{label} · {plural(paired.pairs.length, "matched run")} · {paired.excluded} too short</p>
    {paired.pairs.length ? <>
      <div className="grid gap-3 sm:grid-cols-3">
        {([["Opener", starts], [label, later]] as const).map(([title, t]) =>
          <div key={title}><h4 className="font-semibold">{title}</h4>
            {record(t)} · {signed.format(t.margin!)} points per game</div>)}
        <div><h4 className="font-semibold">Mean change</h4>
          {signed.format(paired.swing!)} margin · {signed.format(paired.scoring!)} scored · {signed.format(paired.allowed!)} allowed</div>
      </div>
      <p>Margin improved in {paired.improved}, held in {paired.unchanged} and fell in {paired.declined}.
        {" "}Loss to win · {paired.rebounds} · Win to loss · {paired.reversals}</p>
      <p>Both records use only runs reaching the selected game. Changes are later minus opener.
        Opponents can differ and the last observed game may precede the end of a run.</p>
      <details>
        <summary className="cursor-pointer py-3">Compare scores by run</summary>
        <ul className="divide-y">{paired.pairs.map(p => <li className="py-1" key={p.start.ref}>
          <strong>{p.start.side} · {p.transition} · Margin change {signed.format(p.swing)}</strong>
          <div className="grid sm:grid-cols-2">{[p.start, p.later].map((g,i) =>
            <a key={g.ref} className={link} href={"/data/lookup?record=" + g.ref + "#record"}>
              Game {i ? p.position : 1} · {g.date} · {g.opponent} · {g.scored}–{g.allowed}
            </a>)}</div>
        </li>)}</ul>
      </details>
      <a className={link} download href={"/data/trips/results.csv?" + query({ detail: "pairs" })}>Download comparisons CSV</a>
    </> : report.longest < 2 ? <p>No multi-game runs. Include more dates or relax the split rule.</p> :
    <a className={link} href={"/data/trips?" + query({ position: "Last observed" }) + "#pairs"}>
      Choose the last observed game of each multi-game run
    </a>}
  </section>;
}

function Results({ report }: { report: Report }) {
  const { team, filters, through, rows, total, opening, closing, consecutive, available, longest, query, source } = report;
  return <section id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{team.name} · {plural(rows.length, "run")} · {plural(total.count, "game")}</h2>
    <p>{filters.season} season through {through} · {plural(available, "run")} before designation and length filters</p>
    <div className="flex flex-wrap gap-x-5">
      <a className={link} href={"/data/trips?" + query() + "#results"}>Link to this view</a>
      <a className={link} href={"/data/trips?" + query({ side: "All", min: "1" }) + "#results"}>Include all runs</a>
      <a className={link} href={"/data/rest?" + new URLSearchParams({ team: team.name, season: filters.season })}>Full season rest report</a>
    </div>
    {!rows.length ? <p>No qualifying runs. Try a later date or include shorter runs.</p> : <>
      <div className={panel}>
        <h3 className="text-lg font-bold">{team.code} record · {record(total)}</h3>
        <p>Longest run · {plural(longest, "game")} · Mean margin {signed.format(total.margin!)} points per game</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {([["Openers",opening],["Final games",closing],["On consecutive days",consecutive]] as const).map(([label,t]) =>
            <div key={label}><h4 className="font-semibold">{label}</h4>
              {t.count ? record(t) + " · " + signed.format(t.margin!) + " points per game" : "No games"}</div>)}
        </div>
        <p>Records show wins, losses and ties. Margins are from {team.code}’s perspective. Openers and final games
          use the first and last observed game of each multi-game run. Consecutive days counts a game played one day after another in the same run.</p>
      </div>
      <div className="flex flex-wrap gap-x-5">
        <a className={link} download href={"/data/trips/results.csv?" + query()}>Download runs CSV</a>
        <a className={link} download href={"/data/trips/results.csv?" + query({ detail: "games" })}>Download games CSV</a>
      </div>
      <section className={panel}>
        <h3 className="text-lg font-bold">Run length by start date</h3>
        <SquareSeries metric="Games" label="start" rows={rows.map(r => ({ start: r.first.date, Games: r.count }))}/>
        <p>Open a run to check individual scores. The latest observed run may continue beyond the selected date.</p>
        <div className="divide-y">
          {rows.map(r => <details key={r.first.ref} className="py-1">
            <summary className="cursor-pointer py-3 leading-6">
              <strong>{r.first.date} · {r.side} · {plural(r.count, "game")}</strong> · {record(r)} · {signed.format(r.margin!)} per game
              {r.latest && " · Latest observed"}
            </summary>
            <p>Through {r.end.date} · {plural(r.span, "calendar day")} · {plural(r.rivals, "opponent")} · {r.consecutive.length} on consecutive days</p>
            <ol>{r.games.map(g => <li key={g.ref} className="flex flex-wrap items-center gap-x-4">
              <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>{g.date}</a>
              <span>{g.code} {g.scored}–{g.allowed} {g.opponent} · {signed.format(g.scored - g.allowed)}</span>
            </li>)}</ol>
          </details>)}
        </div>
      </section>
      <PairReport report={report}/>
    </>}
    <div className="flex flex-wrap items-center gap-x-4">
      ESPN via SportsDataverse <a className={link} href={source.url}>Season source CSV</a>
      <a className={link} href={license}>CC BY 4.0</a>
    </div>
  </section>;
}

export default async function TripsPage({ searchParams }: { searchParams: Promise<TripSearch> }) {
  const report = teamTrips(await searchParams);
  const { filters, first, end } = report ?? teamTrips({})!;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA road trips and homestands">
      Compare consecutive home or away games, including playoffs. Designations come from the schedule and cannot establish actual travel or location.
    </PageHeader>
    <form action="/data/trips#results" key={JSON.stringify(filters)} className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid min-w-0 gap-1">Team
          <select name="team" className={field} defaultValue={filters.team}>
            {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>
        {(Object.keys(tripFilters) as (keyof typeof tripFilters)[]).map(k =>
          <label key={k} className="grid min-w-0 gap-1">{labels[k]}
            <select name={k} className={field} defaultValue={filters[k]}>
              {tripFilters[k].map(v => <option key={v}>{v}</option>)}
            </select>
          </label>)}
        <label className="grid min-w-0 gap-1">Through date
          <input type="date" name="through" defaultValue={filters.through} className={field}/>
        </label>
      </div>
      <p>Choose {first} to {end} for the displayed season or leave blank for its final date. Switching seasons may require clearing the date.</p>
      <p>A change of designation always starts a new run. Optionally split a run after at least the chosen number of full days between games.</p>
      <div className="flex flex-wrap gap-x-4">
        <button className={buttonVariants({ className: "min-h-11" })}>Show runs</button>
        <a className={link} href="/data/trips">Reset</a>
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p id="results" role="alert">Choose listed filters and a date in the selected season. Default settings are shown.</p>}
  </div>;
}
