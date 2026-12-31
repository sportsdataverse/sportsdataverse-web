import { squarePath } from "@sportsdataverse/sdvplot/bins";
import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { buttonVariants } from "@components/ui/buttonVariants";
import { gameFilters } from "@lib/dailyScores";
import { gameCalendar, measures, months, weekdays, type CalendarSearch } from "@lib/gameCalendar";
import { license } from "@lib/publicData";
import { sqlTeams } from "@lib/sqlTeams";

export const metadata = { title: "NBA game calendar" };
const field = control + " min-w-0 min-h-11 max-sm:text-base";
const link = textLink + " inline-flex min-h-11 items-center";
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const title = (month: string) => monthFormat.format(new Date(month + "-01"));
type Report = NonNullable<ReturnType<typeof gameCalendar>>;

function Month({ report }: { report: Report }) {
  const { cells, offset, filters, peak, periods, leaders } = report;
  return <section aria-label="Monthly grid" className="max-w-2xl space-y-3">
    <h3 className="text-lg font-bold">{filters.measure} by date</h3>
    <p>Each square shows the count for this measure. Stronger shading marks a higher count.
      A dash means outside the archive. Select a date for the daily totals.</p>
    <div className="grid grid-cols-7 gap-1 text-center">
      {weekdays.map(d => <strong key={d}>{d}</strong>)}
      {Array.from({ length: offset }, (_,i) => <span key={i}/>)}
      {cells.map((d,i) => !d ?
        <span key={i+offset} className="py-1 text-muted-foreground">{i+1}<br/>–</span> :
        <a key={d.date} href={"#day-" + d.date} aria-label={`Day ${i+1} ${d.value} ${filters.measure} · ${d.date}`}
          className="grid min-h-16 place-items-center rounded border py-1 hover:border-primary focus-visible:outline-2">
          <span className="text-xs">{i+1}</span>{" "}
          <span className="relative grid size-8 place-items-center font-bold">
            <svg className="absolute inset-0 text-primary" aria-hidden="true" viewBox="0 0 32 32">
              <path transform="translate(16 16)" fill="currentColor" opacity={0.04 + 0.21 * d.value / (peak || 1)} d={squarePath(30)}/>
            </svg>
            <span className="relative">{d.value}</span>
          </span>
        </a>)}
    </div>
    {leaders.length > 0 && <p>Highest count · {peak} on {leaders.map(d => d.date.slice(-2)).join(", ")}</p>}
    <details>
      <summary className="cursor-pointer py-3 font-medium">Compare weekdays</summary>
      <ul>{periods.map(p => <li key={p.label} className="flex flex-wrap justify-between gap-x-2 border-t py-2">
        <strong>{p.label} · {p.dates} dates</strong>
        <span>{p.games} selected · {filters.measure} {p.value}</span>
      </li>)}</ul>
    </details>
  </section>;
}

function TeamMonth({ report }: { report: Report }) {
  const { ledger, filters, query } = report;
  if (!ledger) return null;
  return <section className={panel} aria-label="Team results">
    <h3 className="text-lg font-bold">{filters.team} by game</h3>
    <p>{ledger.scored} points scored · {ledger.conceded} allowed · {ledger.opponents} distinct opponents</p>
    <p>Wins, losses and ties in this month’s selected sample. Categories overlap.
      Consecutive dates and repeat meetings refer only to earlier games in this sample.</p>
    <ul className="grid gap-2 sm:grid-cols-3">
      {ledger.segments.map(s => <li key={s.label} className="border-l-2 pl-3">
        <strong>{s.label}</strong>
        <p>{s.games ? s.wins + "–" + s.losses + "–" + s.ties + " · Net " + s.net : "No games"}</p>
      </li>)}
    </ul>
    <a className={link} download href={"/data/calendar/results.csv?" + query() + "&detail=ledger"}>Download team progress CSV</a>
    <ol className="divide-y">
      {ledger.rows.map(r => <li key={r.ref} className="grid gap-x-4 py-2 sm:grid-cols-2">
        <div>
          <a className={link} href={"#day-" + r.date}>{r.date} · {r.venue} · {r.opponent}</a>
          <p>Meeting {r.meeting}{r.daysSince !== null && " · Days since prior game " + r.daysSince}</p>
        </div>
        <div className="self-center">
          <strong>{r.result} · {r.points}–{r.allowed} · Margin {r.margin}</strong>
          <p>To date {r.wins}–{r.losses}–{r.ties} · Net {r.balance}</p>
        </div>
      </li>)}
    </ol>
  </section>;
}

function Results({ report }: { report: Report }) {
  const { filters, query, source, previous, next, days, games, active, points } = report;
  const href = (patch: Partial<typeof filters>) => "/data/calendar?" + query(patch) + "#results";
  return <section id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{title(filters.month)} · {filters.team} · {games.length} {games.length === 1 ? "game" : "games"}</h2>
    <p>{filters.sample} · Active on {active.length} of {days.length} covered dates · {points.toLocaleString("en-US")} points
      {games.length > 0 && " · " + (points / games.length).toFixed(1) + " per game"}</p>
    <nav aria-label="Archived months" className="flex flex-wrap gap-x-5">
      {previous && <a className={link} href={href({ month: previous })}>Previous · {title(previous)}</a>}
      <a className={link} href={href({})}>Link to this month</a>
      {next && <a className={link} href={href({ month: next })}>Next · {title(next)}</a>}
    </nav>
    {!games.length && <p>No matching games. <a className={link} href={href({ team: "All", sample: "All games" })}>Include all games</a></p>}
    <Month report={report}/>
    <TeamMonth report={report}/>
    <div className="flex flex-wrap gap-x-5">
      <a className={link} download href={"/data/calendar/results.csv?" + query()}>Download days CSV</a>
      {!!games.length && <a className={link} download href={"/data/calendar/results.csv?" + query() + "&detail=games"}>Download games CSV</a>}
    </div>
    <h3 className="text-lg font-bold">Daily totals</h3>
    <p>Scoreboards keep the game filter and show all teams. The daily list and downloads keep the team selection.</p>
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {days.map(d => <li key={d.date} id={"day-" + d.date} tabIndex={-1} className={panel + " scroll-mt-24 target:ring-2 target:ring-primary"}>
        <h4 className="font-semibold">{weekdays[d.weekday]} · {d.date}</h4>
        <p>{d.games.length} of {d.count} {d.count === 1 ? "game" : "games"} · {d.points} points</p>
        {!!d.games.length && <>
          <p>Home wins {d.home} · Away wins {d.away} · Ties {d.ties} · Within 5 {d.close}</p>
          {filters.team !== "All" && d.games.map(g =>
            <a className={link} key={g.ref} href={"/data/lookup?record=" + g.ref + "#record"}>
              {g.visiting ?? g.away} {g.road} at {g.hosting ?? g.home} {g.host}
            </a>)}
        </>}
        <div className="flex flex-wrap gap-x-4">
          {!!d.count && <a className={link} href={d.scoreboard}>Scoreboard</a>}
          <a className={link} href="#results">Back to month</a>
        </div>
      </li>)}
    </ul>
    <div className="flex flex-wrap items-center gap-x-4">
      ESPN via SportsDataverse <a className={link} href={source.url}>Season source CSV</a>
      <a className={link} href={license}>CC BY 4.0</a>
    </div>
  </section>;
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<CalendarSearch> }) {
  const report = gameCalendar(await searchParams);
  const { filters } = report ?? gameCalendar({})!;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA game calendar">
      Explore archived scores by month, including playoffs and all-star games. Dates use the published schedule.
    </PageHeader>
    <form action="/data/calendar#results" className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Month
          <select name="month" className={field} defaultValue={filters.month}>
            {months.map(m => <option key={m} value={m}>{title(m)}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Team
          <select name="team" className={field} defaultValue={filters.team}>
            <option value="All">All teams</option>
            {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Game filter
          <select name="sample" className={field} defaultValue={filters.sample}>
            {gameFilters.map(v => <option key={v}>{v}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Calendar measure
          <select name="measure" className={field} defaultValue={filters.measure}>
            {measures.map(v => <option key={v}>{v}</option>)}
          </select>
        </label>
      </div>
      <p>The game filter changes every total. The measure changes only what each square counts. Within 5 includes five-point finishes.</p>
      <div className="flex flex-wrap gap-x-4">
        <button className={buttonVariants({ className: "min-h-11" })}>Show month</button>
        <a className={link} href="/data/calendar">Reset</a>
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p id="results" role="alert">Choose a listed month, team, filter and measure. Default settings are shown.</p>}
  </div>;
}
