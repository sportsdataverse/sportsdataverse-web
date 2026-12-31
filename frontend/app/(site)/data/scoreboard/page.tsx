import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { slateContext, dailyScores, exampleDay, gameFilters, gameOrders, slates } from "@lib/dailyScores";

export const metadata = { title: "NBA daily scoreboard" };
const link = textLink + " inline-flex min-h-11 items-center";
const input = control + " min-h-11 min-w-0 max-sm:text-base";
type Report = NonNullable<ReturnType<typeof dailyScores>>;

function Games({ report }: { report: Report }) {
  const { rows, order, points, leaders, finishes, away, home, ties, date, query } = report;
  if (!rows.length) return report.count ?
    <a className={link} href={"/data/scoreboard?" + query({ sample: "All games" }) + "#results"}>Show all games on this date</a>
    : <p>No archived scores on this date. Try a neighboring game day.</p>;
  return <>
    <section className={panel}>
      <h3 className="text-xl font-bold">Daily leaders</h3>
      <p>{points.toLocaleString("en-US")} points · {(points / rows.length).toFixed(1)} per game · {away} away wins · {home} home wins · {ties} ties</p>
      <div className="flex flex-wrap gap-x-5">
        {leaders.map(t => <a key={t.ref + t.team} className={link} href={"#game-" + t.ref}>Top score · {t.team} · {t.points}</a>)}
        {finishes.map(g => <a key={g.ref} className={link} href={"#game-" + g.ref}>
          Closest · {g.visiting ?? g.away} at {g.hosting ?? g.home} · {g.margin} points</a>)}
      </div>
      <SquareSeries metric={order === "Highest total" ? "Total" : "Margin"} label="Game"
        rows={rows.map((g, i) => ({ Game: g.club ? g.visiting + " at " + g.hosting : "Game " + (i + 1),
          Margin: g.margin, Total: g.total }))}/>
      <p>Leaders and averages use the selected games. Equal values share a rank. The archive lists the designated away side first.</p>
      <a download className={link} href={"/data/scoreboard/records.csv?" + query()}>Download games CSV</a>
    </section>
    <h3 className="text-xl font-bold">Games by rank · {order}</h3>
    <ol className="grid gap-3 sm:grid-cols-2">
      {rows.map(g => <li key={g.ref} id={"game-" + g.ref} className={panel + " scroll-mt-24"}>
        <p className="font-semibold">#{g.rank} · {g.total} total · {g.margin} margin</p>
        <div className="space-y-2">{[[g.away, g.road], [g.home, g.host]].map(([name, score]) =>
          <p key={name} className={"flex justify-between gap-2 " + (g.winner === name ? "font-bold" : "")}>
            <span>{name}{g.winner === name && " · W"}</span><span>{score}</span>
          </p>)}</div>
        {!g.club && <p>Outside the club standings</p>}
        <div className="flex flex-wrap gap-x-4">
          <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>Score record</a>
          {g.visiting && g.hosting && <a className={link} href={"/data/series?" +
            new URLSearchParams({ team: g.visiting, other: g.hosting, through: date }) + "#results"}>Series through this date</a>}
        </div>
      </li>)}
    </ol>
  </>;
}

function CompareDays({ report }: { report: Report }) {
  const context = slateContext(report);
  if (!context) return null;
  const { selected, days, games, average, high, tight, nearest } = context;
  const same = report.peer === "size";
  const switchView = report.query({peer:same ? "season" : "size"});
  const jump = (date: string) => "/data/scoreboard?" + report.query({date}) + "#daily-context";
  const gap = selected.points_per_game - average;
  return <section id="daily-context" className={panel + " scroll-mt-24"}>
    <h3 className="text-xl font-bold">How this day compares</h3>
    <p>{report.date} · {days.length} dates · {games} games in the {report.slate.source.year} release</p>
    <p>{same ? "Only dates with " + selected.games + " matching games." : "All dates with matching games."}
      {" "}Includes this date and later scores in the release. Ranks compare daily averages before rounding, with equal ranks for ties.</p>
    <a className={link} href={"/data/scoreboard?"+switchView+"#daily-context"}>
      {same ? "Compare all game days" : "Compare days of the same size"}
    </a>
    <dl className="grid gap-3 rounded-md bg-muted p-3 sm:grid-cols-3">
      <div><dt>Highest scoring</dt><dd className="font-semibold">#{selected.score_rank} · {selected.points_per_game.toFixed(1)} points per game</dd></div>
      <div><dt>Closest results</dt><dd className="font-semibold">#{selected.close_rank} · {selected.margin_per_game.toFixed(1)} mean margin</dd></div>
      <div><dt>Within five points</dt><dd className="font-semibold">{selected.close} of {selected.games} · {selected.close_pct.toFixed(1)}%</dd></div>
    </dl>
    <p>Combined scoring across all {games} games averaged {average.toFixed(1)} points.
      Difference for {selected.date} · {gap.toFixed(1)} points per game.</p>
    <p>Open a date below. The earliest date wins a tie for each link.</p>
    <ul>
      <li><a className={link} href={jump(high.date)}>Highest scoring · {high.date} · {high.points_per_game.toFixed(1)} points per game</a></li>
      <li><a className={link} href={jump(tight.date)}>Smallest average margin · {tight.date} · {tight.margin_per_game.toFixed(1)} points</a></li>
      <li>{nearest ? <a className={link} href={jump(nearest.date)}>Nearest scoring average · {nearest.date} · {nearest.points_per_game.toFixed(1)} points per game</a> :
        "No other date matches. Try all game days."}</li>
    </ul>
    <a className={link} download href={"/data/scoreboard/records.csv?" + report.query() + "&detail=context"}>Download daily comparisons CSV</a>
  </section>;
}

function Results({ report }: { report: Report }) {
  const { slate: { source, peak, count, days }, date, sample, query, previous, next, clubs } = report;
  const jump = (d: string) => "/data/scoreboard?" + query({ date: d }) + "#results";
  return <div id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{date} · {report.rows.length} of {report.count} games · {sample}</h2>
    <p>{clubs} club games · {report.count - clubs} other games in the archive for this day</p>
    <nav className="flex flex-wrap gap-x-5" aria-label="Game dates">
      {previous && <a className={link} href={jump(previous)}>Previous game day</a>}
      {next && <a className={link} href={jump(next)}>Next game day</a>}
      <a className={link} href={jump(date)}>Link to scoreboard</a>
    </nav>
    <Games report={report}/>
    <CompareDays report={report}/>
    <section className={panel}>
      <h3 className="text-xl font-bold">{source.year} season · {days.length} dates with scores</h3>
      <p>The calendar covers every game date in this release and counts matching games separately. The busiest day uses the first date tied for the most archived scores.</p>
      <div className="flex flex-wrap gap-x-5">
        <a className={link} href={jump(days[0])}>Opening day</a>
        <a className={link} href={jump(peak)}>Busiest day · {count} games</a>
        <a className={link} href={jump(days.at(-1)!)}>Final day</a>
        <a className={link} download href={"/data/scoreboard/records.csv?" + query() + "&detail=calendar"}>Download season calendar CSV</a>
      </div>
      <div className="flex flex-wrap gap-x-5">
        {clubs > 0 && <a className={link} href={"/data/standings?season=" + source.year + "&through=" + date + "#results"}>Club standings</a>}
        <a className={link} href={source.url}>ESPN schedule via SportsDataverse</a>
        <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify schedule</a>
        <a className={link} href={license}>CC BY 4.0</a>
      </div>
    </section>
  </div>;
}

export default async function ScoreboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const report = dailyScores(await searchParams);
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
    <PageHeader compact title="NBA daily scoreboard">
      Browse archived NBA scores by date, including postseason and all-star games. Use Club games to exclude other teams.
    </PageHeader>
    <form action="/data/scoreboard#results" key={report?.query().toString()} className={panel + " text-sm"}>
      {report?.peer==="size" && <input type="hidden" name="peer" value="size"/>}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid min-w-0 gap-1">Game date
          <input type="date" name="date" className={input} required defaultValue={report?.date ?? exampleDay}/>
        </label>
        <label className="grid min-w-0 gap-1">Games
          <select name="sample" className={input} defaultValue={report?.sample}>
            {gameFilters.map(v => <option key={v}>{v}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Rank games by
          <select name="order" className={input} defaultValue={report?.order}>
            {gameOrders.map(v => <option key={v}>{v}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-5">
        <button className={buttonVariants({ className: "min-h-11" })}>Show scores</button>
        <a className={link} href="/data/scoreboard">Reset</a>
        {slates.map(s => <a className={link} key={s.source.year} href={"/data/scoreboard?date=" + s.days[0] + "#results"}>
          {s.source.year} opener</a>)}
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p role="alert" id="results">Choose a date inside an archived season or open a season above.</p>}
  </div>;
}
