import { csv } from "@lib/csvRows";
import Link from "next/link";
import PublicDataPage, { control, panel, textLink } from "@components/site/PublicDataPage";
import { sqlTeams } from "@lib/sqlTeams";
import { datasets, license } from "@lib/publicData";
import {
  gameFilterIssue, teamReport, hasScore, leagues, lookup, lookupFilters,
  opponents, records, scoringRates, type LookupRecord,
} from "@lib/publicLookup";

export const metadata = { title: "Basketball lookup" };

const input = control + " min-h-11 min-w-0 max-sm:text-base";
const action = textLink + " inline-flex min-h-11 items-center";
const seasons = ["2026", "2025", "2024"];
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 1 });

function gameLink(record: LookupRecord, team: string, opponent?: string) {
  const query = new URLSearchParams({
    kind: "Game", league: record.league, season: String(record.season), team, exact: "1", sort: "newest",
  });
  if (opponent) query.set("opponent", opponent);
  return "/data/lookup?" + query + "#results";
}

function scoreLabel(record: LookupRecord) {
  if (record.kind !== "Game") return "";
  return hasScore(record.scores) ? " · " + record.scores.join(" – ") : " · Score unavailable";
}

function RecordPanel({ record, back, team }: { record: LookupRecord; back: string; team?: string }) {
  const slug = record.kind === "Game" ? "nba-schedule" : record.league.toLowerCase() + "-rosters";
  const source = datasets.find(d => d.slug === slug)?.releases.find(r => r.year === record.season);
  const release = new URLSearchParams({ dataset: slug, season: String(record.season) });
  const [away, home] = record.teams;
  return <section id="record" className={panel + " scroll-mt-24"}>
    <h2 className="text-xl font-bold">{record.name}</h2>
    <p>{record.league} · {record.season} · {record.kind} · {record.date ?? away}
      {scoreLabel(record)}</p>
    <div className="flex flex-wrap gap-x-4 text-sm">
      {record.kind === "Game" && <>
        {record.teams.map(team =>
          <Link prefetch={false} key={team} className={action} href={gameLink(record, team)}>{team} schedule</Link>)}
        <Link prefetch={false} className={action} href={team === home ? gameLink(record, home, away) : gameLink(record, away, home)}>Head to head</Link>
      </>}
      {record.kind === "Team" && <Link prefetch={false} className={action} href={"/data/lookup?" + new URLSearchParams({
        team: record.name, season: String(record.season), kind: "Player", league: record.league, exact: "1",
      }) + "#results"}>View roster</Link>}
      {source && <>
        {record.kind === "Game" && <a href={"/data/quality/report?" + release + "&game=" + record.ref} className={action}>Report game</a>}
        <a href={source.url} className={action}>Source · {source.file}</a>
        <Link prefetch={false} className={action} href={"/data/catalog?" + release}>View catalog</Link>
        <Link prefetch={false} className={action} href={"/data/quality?" + release}>Verify release</Link>
      </>}
      <Link prefetch={false} className={action} href={"/data/lookup?record=" + record.ref + "#record"}>Permanent record link</Link>
      <Link prefetch={false} className={action} href={back}>Back to results</Link>
    </div>
  </section>;
}

function TeamForm({ report, href }: {
  report: NonNullable<ReturnType<typeof teamReport>>; href: (key: string, value: string) => string;
}) {
  const { windows, form, result, streak, biggestWin, biggestLoss } = report;
  function highlight(label: string, item: typeof biggestWin) {
    return item && <Link prefetch={false} className={action} href={href("record", item.game.ref)}>
      {label} · {signed.format(item.margin)} vs {item.opponent} · {item.game.date}
    </Link>;
  }
  return <details className="border-y py-1">
    <summary className="min-h-11 cursor-pointer py-3 font-semibold">Recent form and splits</summary>
    {result && <p>Oldest to newest<br/>{form.join(" · ")}<br/>
      Current streak · {streak} {result.toLowerCase()}{streak === 1 ? "" : result === "Loss" ? "es" : "s"}
    </p>}
    <table className="my-3 w-full max-w-lg text-right">
      <caption className="sr-only">Results by sample with average point margin</caption>
      <thead><tr><th className="text-left" scope="col">Sample</th>
        <th scope="col">W–L–T</th><th scope="col">Avg margin</th></tr></thead>
      <tbody>{windows.map(({ label, totals, margin }) => <tr key={label} className="border-t">
        <th scope="row" className="py-1.5 text-left font-medium">{label}</th>
        <td>{totals.wins}–{totals.losses}–{totals.ties}</td><td>{signed.format(margin)}</td>
      </tr>)}</tbody>
    </table>
    <p className="text-muted-foreground">Wins, losses and ties across matching scores only. Streaks count only filtered games.
      The most recent game breaks ties for biggest margin.</p>
    <div className="flex flex-col items-start">
      {highlight("Biggest win", biggestWin)}
      {highlight("Biggest loss", biggestLoss)}
    </div>
  </details>;
}

function MarginBands({ report, href }: {
  report: NonNullable<ReturnType<typeof teamReport>>; href: (key: string, value: string) => string;
}) {
  const sources = datasets.find(d => d.slug === "nba-schedule")!.releases;
  const rows = report.bands.map(row => {
    const files = sources.filter(r => row.years.split(" ").includes(String(r.year)));
    return { team: report.summary.name, ...row, source: files.map(r => r.url).join(" "),
      sha256: files.map(r => r.sha256).join(" "), attribution: "ESPN via SportsDataverse", license };
  });
  return <details>
    <summary className="min-h-11 cursor-pointer py-3 font-semibold">Results by final margin</summary>
    <p>Group all matching scores by the absolute point difference. Each game counts once.
      The last average excludes that entire group.</p>
    {rows.map(r => <div key={r.band} className="border-t py-3">
      <strong>{r.band} points · Games {r.games} ({(r.share * 100).toFixed(1)}%)</strong>
      <p>W–L–T {r.wins}–{r.losses}–{r.ties} · Home {r.home} · Away {r.away}</p>
      <p>Scored {r.points_for} · Allowed {r.points_against} · Net {signed.format(r.net)}</p>
      <p>Average margin {signed.format(r.average)} · Without this group {r.without_band === null ?
        "No games left" : signed.format(r.without_band)}</p>
      {r.last_record && <a className={action} href={href("record", r.last_record)}>Latest in {r.band} · {r.last_date}</a>}
    </div>)}
    <a className={action} download="margin-groups.csv"
      href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv(rows))}>Save margin groups (CSV)</a>
  </details>;
}

export default async function LookupPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const params = lookupFilters(search);
  const issue = gameFilterIssue(params);
  const ref = Array.isArray(search.record) ? search.record[0] : search.record;
  const selected = ref && records.find(r => r.ref === ref);
  const results = lookup(params);
  const report = teamReport(results, params);
  const summary = report?.summary ?? null;
  const rates = scoringRates(summary);
  const gameCount = results.reduce((n, r) => n + Number(r.kind === "Game"), 0);
  const download = "/data/lookup/games.csv" + (params.size ? "?" + params : "");
  const summaryDownload = "/data/lookup/summary.csv?" + params;
  const rest = new URLSearchParams();
  const restSeason = params.get("season");
  if (restSeason && seasons.includes(restSeason)) rest.set("season", restSeason);
  if (summary && sqlTeams.some(t => t.name === summary.name)) {
    rest.set("team", summary.name);
    const opponent = params.get("opponent");
    if (opponent && sqlTeams.some(t => t.name === opponent)) rest.set("opponent", opponent);
    if (params.has("side")) rest.set("side", params.get("side")!);
  }
  const standings = new URLSearchParams();
  const focus = sqlTeams.find(t => t.name === rest.get("team"));
  if (focus) standings.set("team", focus.code);
  if (restSeason && rest.has("season")) {
    standings.set("season", restSeason);
    const through = params.get("date");
    if (through) standings.set("through", through);
  }
  const size = 20;
  const requested = Array.isArray(search.page) ? search.page[0] : search.page;
  const page = Math.min(Math.max(1, Math.floor(Number(requested)) || 1), Math.ceil(results.length / size) || 1);
  if (page > 1) params.set("page", String(page));
  function href(key?: string, value = "") {
    const next = new URLSearchParams(params);
    if (key) next.set(key, value);
    if (next.get("page") === "1" || key === "season") next.delete("page");
    return "/data/lookup" + (next.size ? "?" + next : "") + (key === "record" ? "#record" : "#results");
  }
  function filter(name: string, label: string, choices: string[]) {
    return <label className="grid min-w-0 gap-1">{label}
      <select name={name} className={input} defaultValue={params.get(name) ?? ""}>
        <option value="">All</option>{choices.map(value => <option key={value}>{value}</option>)}
      </select>
    </label>;
  }
  return <PublicDataPage current="lookup" title="Basketball lookup"
    intro="Find a roster entry, team or final score. Try AJ Smith to compare two players with the same name.">
    <form key={params.toString()} action="/data/lookup#results" className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid min-w-0 gap-1">Name or matchup<input name="q" type="search" className={input}
          defaultValue={params.get("q") ?? ""} placeholder="AJ Smith" maxLength={120}/></label>
        {filter("kind", "Record type", ["Player", "Team", "Game"])}
        {filter("league", "League", leagues)}
        <label className="grid min-w-0 gap-1">Team<input name="team" className={input}
          defaultValue={params.get("team") ?? ""} placeholder="Atlanta Hawks" maxLength={120}/></label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 self-end">
          <input type="checkbox" name="exact" value="1" defaultChecked={params.get("exact") === "1"} />
          Exact team
        </label>
        {filter("opponent", "Opponent (games only)", opponents)}
        {filter("season", "Season", seasons)}
        <label className="grid min-w-0 gap-1">Game date · finals only<input name="date" type="date" className={input}
          defaultValue={params.get("date") ?? ""}/></label>
        <label className="grid min-w-0 gap-1">Date order
          <select name="sort" className={input} defaultValue={params.get("sort") ?? ""}>
            <option value="">Archive order</option>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>
      <details open={params.has("side") || params.has("result") || params.has("close")}>
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">Game filters</summary>
        <p className="text-muted-foreground">Designation and result require an exact team. Home and away follow the schedule, even at neutral sites.
          Result and margin filters exclude missing scores.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {filter("side", "Designation", ["Home", "Away"])}
          {filter("result", "Team result", ["Win", "Loss", "Tie"])}
          <label className="flex min-h-11 cursor-pointer items-center gap-2 self-end">
            <input type="checkbox" name="close" value="1" defaultChecked={params.get("close") === "1"} />
            Margin of 3 points or fewer
          </label>
        </div>
      </details>
      <p className="text-muted-foreground">Enter a full NBA team name and choose Exact team for a scoring summary. Date sorting places rosters last.</p>
      <div className="flex items-center gap-4">
        <button type="submit" className="min-h-11 rounded-md bg-primary px-5 py-2 font-semibold text-primary-foreground">Search</button>
        <Link prefetch={false} href="/data/lookup" className={action}>Clear filters</Link>
      </div>
      <p className="text-muted-foreground">Completed NBA games from 2024–26, NBA rosters from 2025–26 and men’s college rosters from 2025.
        Record links identify public rows. These files do not supply canonical SDV identifiers.</p>
    </form>
    {selected && <RecordPanel record={selected} back={href()} team={summary?.name} />}
    {search.record && !selected && <p role="alert">Record unavailable in this public snapshot.</p>}
    <section id="results" className={panel + " scroll-mt-24"}>
      <h2 className="font-semibold">{results.length.toLocaleString("en-US")} {results.length === 1 ? "record" : "records"}</h2>
      {(params.size > 0 || gameCount > 0) && <div className="flex flex-wrap gap-x-4 text-sm">
        <a className={action} href={href()}>Link to these results</a>
        {gameCount > 0 && <a className={action} href={"/data/standings?" + standings}>NBA standings by date</a>}
        {gameCount > 0 && <a className={action} href={"/data/rest" + (rest.size ? "?" + rest : "")}>NBA rest and workload</a>}
        {gameCount > 0 && <a className={action} href={download} download>
          Download {gameCount.toLocaleString("en-US")} {gameCount === 1 ? "game" : "games"} (CSV)
        </a>}
        {!!report?.windows.length && <a className={action} href={summaryDownload} download>Download team summary (CSV)</a>}
      </div>}
      {summary && <div className="space-y-1 text-sm tabular-nums">
        <h3 className="font-semibold">{summary.name} · {summary.games} scored {summary.games === 1 ? "game" : "games"}</h3>
        {summary.games > 0 && <p>Wins {summary.wins} · Losses {summary.losses} · Ties {summary.ties}
          {" "}· Points for {summary.scored.toLocaleString("en-US")} · Against {summary.allowed.toLocaleString("en-US")}</p>}
        {rates && <p>Net points {signed.format(rates.net)} · Per game {rates.points.toFixed(1)} for,
          {" "}{rates.against.toFixed(1)} against · Average margin {signed.format(rates.margin)}</p>}
        <p className="text-muted-foreground">Totals cover every page of matching completed games, including playoffs when present.
          {summary.unavailable > 0 && ` Excluded ${summary.unavailable} ${summary.unavailable === 1 ? "game" : "games"} without scores.`}</p>
        {report && summary.games > 0 && <MarginBands report={report} href={href} />}
        {report && summary.games > 0 && <TeamForm report={report} href={href} />}
        {!params.has("date") && <div className="flex flex-wrap items-center gap-x-4">
          Season {seasons.map(year => year === params.get("season")
            ? <strong key={year}>{year}</strong>
            : <Link key={year} href={href("season", year)} prefetch={false} className={action}>{year}</Link>)}
        </div>}
      </div>}
      {issue ? <p role="alert">{issue}</p> : !results.length && <p>Check the exact team name, try another season or clear the game filters.</p>}
      <ul className="divide-y">{results.slice((page-1)*size, page*size).map(r => <li key={r.ref}>
        <Link className="flex flex-wrap items-center justify-between gap-1 py-3 hover:text-primary" prefetch={false}
          href={href("record", r.ref)}>
          <span className={textLink}>{r.name}</span>
          <span className="text-sm">{r.league} · {r.season} · {r.kind}
            {r.kind === "Player" && " · " + r.teams[0]}{r.date && " · " + r.date}{scoreLabel(r)}</span>
        </Link>
      </li>)}</ul>
      {results.length > size && <nav aria-label="Results" className="flex flex-wrap items-center gap-x-5 text-sm">
        {page > 1 && <Link prefetch={false} className={action} href={href("page", String(page-1))}>Previous</Link>}
        Page {page} of {Math.ceil(results.length/size)}
        {page*size < results.length && <Link prefetch={false} className={action} href={href("page", String(page+1))}>Next</Link>}
      </nav>}
      <p className="text-sm text-muted-foreground">Selected ESPN records via SportsDataverse ·{" "}
        <a href={license} className={textLink}>CC BY 4.0</a></p>
    </section>
  </PublicDataPage>;
}
