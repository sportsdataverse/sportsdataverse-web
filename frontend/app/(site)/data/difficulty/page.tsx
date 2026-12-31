import { compareWeights } from "@lib/scheduleDifficulty";
import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import type { RestSearch } from "@lib/restReport";
import { difficultyFilters, scheduleDifficulty } from "@lib/scheduleDifficulty";
import { sqlTeams } from "@lib/sqlTeams";

export const metadata = { title: "NBA schedule difficulty" };
type Report = NonNullable<ReturnType<typeof scheduleDifficulty>>;
const labels = { team: "Team", season: "Season ending", sample: "Game sample", recent: "Last matching games",
  weight: "Weighting", min: "Rated games to rank", outside: "Outside games required" };
const keys = Object.keys(labels) as (keyof typeof labels)[];
const link = textLink + " inline-flex min-h-11 items-center";
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const names = new Map(sqlTeams.map(t => [t.code, t.name]));
const signed = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3, signDisplay: "exceptZero" });

function Opponents({ report }: { report: Report }) {
  const { focus, query } = report;
  return <section className={panel}>
    <h3 className="text-lg font-bold">Opponent records</h3>
    <p>Outside records show wins, losses and ties against other teams. Expand a club to see the selected meetings.</p>
    <div className="divide-y">{focus.opponents.map(o =>
      <details key={o.code}>
        <summary className="cursor-pointer py-3">
          <strong>{o.code}</strong> · {o.meetings.length} played · {o.rest.wins}–{o.rest.losses}–{o.rest.ties} outside
          {" · "}{o.rate === null ? "Excluded" : (100 * o.rate).toFixed(2) + "%"}
        </summary>
        <p>{names.get(o.code)} · {o.rest.count} outside games · {o.weight
          ? "Weight " + o.weight + " of " + focus.totalWeight : "Too few outside games"}</p>
        <ul>{o.meetings.map(g => <li key={g.ref}>
          <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>{g.date} · {g.side} · {g.scored}–{g.allowed}</a>
        </li>)}</ul>
        <a className={link} href={"/data/difficulty?" + query({ team: o.code }) + "#results"}>Inspect {names.get(o.code)}</a>
      </details>)}
    </div>
  </section>;
}

function Rankings({ report }: { report: Report }) {
  const { rows, ranked, query, focus } = report;
  return <section className={panel}>
    <h3 className="text-lg font-bold">Schedule ranks · {ranked.length} eligible</h3>
    <p>Higher percentages mean tougher schedules. Equal scores at two decimal places share a rank.
      Each row shows rated games out of all selected games.</p>
    <ol className="divide-y">{rows.map(t => <li key={t.code}>
      <a className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 px-1 py-1 hover:bg-muted aria-current:bg-muted"
        aria-current={focus.code === t.code ? "true" : undefined} href={"/data/difficulty?" + query({ team: t.code }) + "#results"}>
        <span>{t.rank ? "#" + t.rank : "—"} · <span className={textLink}>{t.code}</span></span>
        <span>{t.count}/{t.games.length} · {t.score === null ? "Unrated" : t.score.toFixed(2) + "%"}</span>
      </a>
    </li>)}</ol>
  </section>;
}

function Weighting({ report }: { report: Report }) {
  const { ranks, details, selected } = compareWeights(report);
  const { query, filters } = report;
  const other = filters.weight === "Per game" ? "Per opponent" : "Per game";
  const ranked = ranks.filter(t=>t.eligible);
  return <section className={panel} aria-label="Weight comparison">
    <h3 className="text-lg font-bold">How do repeat opponents affect the ranking?</h3>
    <p>Compare equal opponent weights with equal game weights for all clubs. Positive changes mean a tougher schedule by game.</p>
    {selected.game_score === null ? <p>No rated games for {selected.team}.</p> : <>
      <p>{selected.team} · By opponent {selected.opponent_score}% · By game {selected.game_score}% · Difference {signed.format(selected.difference_pp!)} percentage points</p>
      {selected.eligible && <p>Rank {selected.opponent_rank} → {selected.game_rank} · Places gained {signed.format(selected.places_gained!)}</p>}
      <p>{selected.games-selected.opponents} repeat meetings among {selected.games} rated games.</p>
      <details>
        <summary className="cursor-pointer py-3">Explain the difference by opponent</summary>
        <p>Each effect multiplies the change in weight by the opponent’s win rate minus the equally weighted average.
          Effects add to the score difference before rounding.</p>
        <ul className="divide-y">{details.map(d=><li key={d.opponent} className="py-2">
          <strong>{d.opponent} · {signed.format(d.effect_pp)} percentage points</strong>
          <p>{d.meetings} meetings · Weight {(d.equal_share*100).toFixed(2)}% → {(d.game_share*100).toFixed(2)}%</p>
        </li>)}</ul>
      </details>
      <a download className={link} href={"/data/difficulty/records.csv?"+query({detail:"effects"})}>Download opponent effects CSV</a>
    </>}
    {!!ranked.length && <details>
      <summary className="cursor-pointer py-3">Compare rank changes across {ranked.length} teams</summary>
      <p>Largest absolute movements first, ties in alphabetical order.</p>
      <ul>{ranked.map(t=><li key={t.team}><a className={link} href={"/data/difficulty?"+query({team:t.team})+"#results"}>
        {t.team} · Rank {t.opponent_rank} → {t.game_rank} · Places gained {signed.format(t.places_gained!)}</a></li>)}</ul>
    </details>}
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={"/data/difficulty?"+query({weight:other})+"#results"}>Switch to {other}</a>
      <a className={link} download href={"/data/difficulty/records.csv?"+query({detail:"weights"})}>Download weighting comparison CSV</a>
    </div>
  </section>;
}

function Results({ report }: { report: Report }) {
  const { filters, through, focus, query, median, source } = report;
  const { strong, score, rated, games, count } = focus;
  const csv = "/data/difficulty/records.csv?" + query();
  const standings = new URLSearchParams({ season: filters.season, team: filters.team, sample: filters.sample, through });
  return <section id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{focus.name} · {through}</h2>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="border-l-2 border-primary pl-3">
        <p>Schedule difficulty</p>
        <p className="text-2xl font-bold">{score === null ? "Unrated" : score.toFixed(2) + "%"}</p>
        <p>{focus.rank ? "Rank " + focus.rank : "Below the ranking minimum"}</p>
      </div>
      <div className="border-l-2 border-primary pl-3">
        <p>Rated games</p>
        <p className="text-2xl font-bold">{count} of {games.length}</p>
        <p>{rated.length} of {focus.opponents.length} opponents qualified</p>
      </div>
      <div className="border-l-2 border-primary pl-3">
        <p>Against .500 or better</p>
        <p className="text-2xl font-bold">{strong.count ? [strong.wins, strong.losses, strong.ties].join("–") : "—"}</p>
        <p>Wins, losses and ties in {strong.count} games</p>
      </div>
    </div>
    {median !== null && score !== null &&
      <p>Median among ranked schedules · {median.toFixed(3)}%. Difference · {signed.format(score - median)} percentage points.</p>}
    {!focus.rank && <p>{!games.length ? "No games match this selection." : "Too few rated games to rank this team."}{" "}
      <a className={link} href={"/data/difficulty?" + new URLSearchParams({ team: filters.team, season: filters.season }) + "#results"}>
        Restore full season
      </a>
    </p>}
    <div className="flex flex-wrap gap-x-4">
      <a href={"/data/difficulty?" + query() + "#results"} className={link}>Link to schedule</a>
      <a href={csv} download className={link}>Download rankings CSV</a>
      {games.length > 0 && <a href={csv + "&detail=games"} download className={link}>Download games CSV</a>}
      <a href={"/data/standings?" + standings + "#results"} className={link}>Standings through {through} without the recent cap</a>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <section className={panel}>
          <h3 className="text-lg font-bold">How the score works</h3>
          <p>For each opponent, take its win percentage through {through} against every other team except {focus.code}.
            Ties count half. Omit opponents with fewer than {filters.outside} outside games.</p>
          <p>Average these percentages before rounding. {filters.weight === "Per game" ?
            "Every rated meeting counts once, so repeated opponents carry extra weight." :
            "Each rated opponent counts once, even if the teams met repeatedly."}
            {" "}The .500 record counts games in either mode.</p>
          <p>This is a snapshot at the cutoff. It can include results recorded after the teams met.
            The selected schedule may include postseason games.</p>
          {rated.length > 0 && <SquareSeries metric="Opponent win %" label="Team" rows={rated.slice(0,8).map(o =>
            ({ Team: o.code, "Opponent win %": Number((o.rate! * 100).toFixed(2)) }))}/>}
          {rated.length > 8 && <p>Showing the eight highest opponent percentages. All records follow.</p>}
        </section>
        {games.length > 0 && <Opponents report={report}/>}
      </div>
      <Rankings report={report}/>
    </div>
    <Weighting report={report}/>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={source.url}>ESPN schedule via SportsDataverse</a>
      <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify schedule</a>
      <a className={link} href={license}>CC BY 4.0</a>
    </div>
  </section>;
}

export default async function DifficultyPage({ searchParams }: { searchParams: Promise<RestSearch> }) {
  const report = scheduleDifficulty(await searchParams);
  const { filters, cutoff, first, end, query } = report ?? scheduleDifficulty({})!;
  return <div className="mx-auto max-w-6xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA schedule difficulty">Compare the opponents each team faced using their records against other clubs.</PageHeader>
    <form key={query().toString()} action="/data/difficulty#results" className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {keys.map(key => <label key={key} className="grid min-w-0 gap-1">
          {labels[key]}<select className={input} name={key} defaultValue={filters[key]}>
            {difficultyFilters[key].map(value => <option key={value} value={value}>{key === "team" ? names.get(value) : value}</option>)}
          </select>
        </label>)}
        <label className="grid min-w-0 gap-1">Through date
          <input className={input} type="date" name="through" defaultValue={cutoff}/>
        </label>
      </div>
      <p>Choose {first} to {end} or leave blank for the full season. The game sample and recent game cap
        apply only to the schedule being measured. Within 5 means a final margin of five points or fewer.</p>
      <div className="flex gap-x-4">
        <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Rank schedules</button>
        <a href="/data/difficulty" className={link}>Reset</a>
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p id="results" role="alert">Choose a listed team, sample and valid date for the season. The form shows default settings.</p>}
  </div>;
}
