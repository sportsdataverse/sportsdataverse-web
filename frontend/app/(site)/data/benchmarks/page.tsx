import PageHeader from "@components/site/PageHeader";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { benchmarkStability, benchmarks, metrics, samples, seasons, type Choices } from "@lib/teamBenchmarks";
import { sqlTeams, teamGames } from "@lib/sqlTeams";
import { releaseLinks } from "@lib/qualityView";
import { license } from "@lib/publicData";

export const metadata = { title: "NBA team benchmarks" };
const action = textLink + " inline-flex min-h-11 items-center";
const select = control + " min-h-11 min-w-0 max-sm:text-base";

export default async function BenchmarksPage({ searchParams }: { searchParams: Promise<Choices> }) {
  const report = benchmarks(await searchParams);
  if (!report) return <div className="mx-auto max-w-4xl space-y-5 px-4">
    <PageHeader title="NBA team benchmarks">Choose a listed team, season, measure and game minimum.</PageHeader>
    <a href="/data/benchmarks" className={action}>Reset rankings</a>
  </div>;
  const { year, focus, min, selected, key, digits, label, median, rows, history, link, source, ascending } = report;
  const scenarios = benchmarkStability(report);
  const ranks = scenarios.flatMap(s => s.rank === null ? [] : [s.rank]);
  const fmt = (value: number) => value.toFixed(digits);
  const signed = (n: number) => Number(fmt(n)) === 0 ? fmt(0) : (n > 0 ? "+" : "") + fmt(n);
  const links = releaseLinks({ slug: "nba-team-stats", year });
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="NBA team benchmarks">Compare reported team statistics using the same game minimum.</PageHeader>
    <form key={link()} action="/data/benchmarks#results" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid min-w-0 gap-1">Season ending
        <select className={select} name="season" defaultValue={year}>{seasons.map(y => <option key={y}>{y}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Measure
        <select className={select} name="metric" defaultValue={key}>
          {metrics.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Minimum games
        <select className={select} name="min" defaultValue={min}>{samples.map(n => <option key={n}>{n}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Focus team
        <select className={select} name="team" defaultValue={focus.code}>
          {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>
      <button className={buttonVariants({className:"min-h-11"})}>Update rankings</button>
      <a className={action} href="/data/benchmarks">Reset rankings</a>
    </form>
    <section id="results" tabIndex={-1} className={panel + " scroll-mt-24"}>
      <h2 className="text-2xl font-bold">{year} · {label}</h2>
      {year === 2026 && <p className="border-l-2 border-primary pl-3">The source reports 4 to 82 games per team in 2026.
        Totals across unequal samples can mislead. <a className={textLink} href={link({ min: "82" }) + "#results"}>Use 82 games</a></p>}
      <p className="tabular-nums">{rows.length} of 30 teams · At least {min} {min === "1" ? "game" : "games"} · Median {fmt(median)}</p>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-lg font-bold">{focus.name}</h3>
          {selected ? <p>Rank {selected.rank} · {fmt(selected.value)} over {selected.games} games.
            Difference from the median {signed(selected.gap)}{key.endsWith("Pct") && " percentage points"}.</p>
            : <p>Below the minimum. <a className={textLink} href={link({ min: "1" }) + "#results"}>Include shorter samples</a></p>}
          <div className="flex flex-wrap gap-x-5 text-sm">
            <a className={action} href={link({ season: String(Math.max(2025, year)) }).replace("/benchmarks?", "/movers?")}>Compare seasons</a>
            <a className={action} href={"/data/benchmarks/cohort?" + new URLSearchParams({ reference: String(year), team: focus.code, metric: key, min })}>Track a common cohort</a>
            <a className={action} href={link().replace("/benchmarks?", "/benchmarks/frontier?")}>Compare two measures</a>
            <a className={action} href={teamGames(source.file, focus.name)}>Open game log</a>
            <a className={action} href={link() + "#results"}>Link to rankings</a>
          </div>
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold">Reported history · all samples</h3>
          <SquareSeries label="sample" metric={label} rows={history.map(h =>
            ({ sample: h.year + " · " + h.games + " GP", [label]: Number(fmt(h.value)) }))}/>
          <p className="text-xs">GP means games played. Each square shows a published value, even below the minimum.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={action} download href={link().replace("?", "/table.csv?")}>Download {rows.length} teams (CSV)</a>
        <a className={action} href={links.path}>Verify season CSV</a>
        <a className={action} href={links.catalog}>Field definitions</a>
      </div>
      <section id="stability" className="space-y-2 text-sm tabular-nums">
        <h3 className="text-lg font-bold">Rank stability · {focus.name}</h3>
        <p>Eligible at {ranks.length} of {scenarios.length} minimums.
          {!!ranks.length && <> Rank range {Math.min(...ranks)}–{Math.max(...ranks)}.</>}
          {" "}Ranks depend on which teams qualify. The percentage counts strictly worse peers, excluding the focus team.</p>
        <ul className="divide-y">{scenarios.map(s => <li key={s.minimum_games} className="py-2">
          <a className={action} href={link({ min: String(s.minimum_games) }) + "#stability"}>
            Minimum {s.minimum_games} · {s.teams} eligible · Median {fmt(s.median)}
          </a>
          {s.rank === null ? <p>Excluded · {s.games_short} more games required</p> : <>
            <p>Rank {s.rank} · Gap from median {signed(s.gap!)}
              {s.places_gained !== null && <> · Places gained vs minimum {min} · {s.places_gained}</>}</p>
            <p>Ahead {s.ahead} · Tied {s.tied} · Behind {s.behind}
              {s.fraction_beaten !== null && <> · Outranked {(100 * s.fraction_beaten).toFixed(1)}% of peers</>}</p>
          </>}
        </li>)}</ul>
        <a className={action} download href={link().replace("?", "/table.csv?") + "&detail=stability"}>Save threshold comparison (CSV)</a>
      </section>
      <p className="text-sm">{ascending ? "Lowest first." : "Highest first."} Exact ties share a rank before rounding.
        Choose a team code to see its history. The median gives each eligible team equal weight.</p>
      <table className="w-full text-right text-sm tabular-nums max-sm:text-xs">
        <caption className="sr-only">{year} · {label} · Difference from median</caption>
        <thead><tr>{["Rank", "Team", "GP", "Value", "Diff."].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr className={"border-t" + (r === selected ? " bg-muted font-bold" : "")} key={r.code}>
          <td>{r.rank}</td><th scope="row"><a className={action} href={link({team:r.code}) + "#results"}
            aria-current={r === selected ? "true" : undefined}>{r.code}</a></th>
          <td>{r.games}</td><td>{fmt(r.value)}</td><td>{signed(r.gap)}</td>
        </tr>)}</tbody>
      </table>
      <p className="text-sm">Adapted from <a href={source.url} className={textLink}>ESPN via SportsDataverse</a>
        {" "}· <a href={license} className={textLink}>CC BY 4.0</a> · <a href="/data/embeds" className={textLink}>Chart embeds</a></p>
    </section>
  </div>;
}
