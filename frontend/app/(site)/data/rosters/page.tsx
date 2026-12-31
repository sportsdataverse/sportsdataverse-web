import Continuity from "./Continuity";
import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import {
  compareRosters, findRosters, rosterRecord, rosterOverlap, samples, type RosterReport, type RosterSearch,
} from "@lib/rosterComparison";

export const metadata = { title: "Basketball roster comparison" };

const link = textLink + " inline-flex min-h-11 items-center";
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const button = buttonVariants({ className: "min-h-11" });
const section = panel + " scroll-mt-24 text-sm";
const pageSize = 10;
const href = (params: Record<string, string> | URLSearchParams, anchor: string) =>
  "/data/rosters?" + new URLSearchParams(params) + "#" + anchor;

function paginate({ params, anchor, value, total }: {
  params: URLSearchParams; anchor: string; value: string | string[] | undefined; total: number;
}) {
  const pages = Math.ceil(total / pageSize);
  const page = Math.min(pages, typeof value === "string" && /^[1-9]\d?$/.test(value) ? Number(value) : 1);
  function to(n: number) {
    const next = new URLSearchParams(params);
    if (n > 1) next.set(anchor + "Page", String(n));
    return href(next, anchor);
  }
  const offset = Math.max(0, page - 1) * pageSize;
  return { offset, nav: pages > 1 && <nav className="flex flex-wrap items-center gap-x-4" aria-label={anchor + " pages"}>
    {page > 1 && <a className={link} href={to(page - 1)}>Previous</a>}
    Page {page} of {pages}
    {page < pages && <a className={link} href={to(page + 1)}>Next</a>}
  </nav> };
}

function KeepSelection({ params }: { params: URLSearchParams | RosterReport["selection"] }) {
  return [...new URLSearchParams(params)].map(([key, value]) =>
    <input type="hidden" key={key} name={key} value={value}/>);
}

function TeamFinder({ report, search }: { report: RosterReport; search: RosterSearch }) {
  const { a, b, years, selection } = report;
  const year = typeof search.year === "string" && years.includes(search.year) ? search.year : years[0];
  const term = typeof search.team === "string" ? search.team.trim().slice(0, 64) : "";
  const matches = search.team === undefined ? null : findRosters(report, year, term);
  const { offset, nav } = paginate({
    params: new URLSearchParams({ ...Object.fromEntries(report.filters), team: term, year }),
    anchor: "teams", value: search.teamsPage, total: matches?.length ?? 0,
  });
  return <section className={section} id="teams" tabIndex={-1}>
    <h2 className="text-xl font-bold">Choose a team</h2>
    <form action="/data/rosters#teams" className="grid items-end gap-3 sm:grid-cols-[1fr_9rem_auto]">
      <KeepSelection params={report.filters}/>
      <label className="grid min-w-0 gap-1">Team name
        <input type="search" maxLength={64} name="team" className={input} defaultValue={term} placeholder="Leave blank to browse"/>
      </label>
      <label className="grid min-w-0 gap-1">Season ending
        <select name="year" className={input} defaultValue={year}>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
      </label>
      <button type="submit" className={button}>Find teams</button>
    </form>
    {matches && <>
      <p>{matches.length} {matches.length === 1 ? "team" : "teams"} in {year}.
        {matches.length ? " Pick a side to replace. Changing teams clears name filters." : " Shorten the name or browse all teams."}</p>
      <ul className="divide-y">{matches.slice(offset, offset + pageSize).map(team =>
        <li className="flex flex-wrap items-center gap-x-4 py-1" key={team}>
          <strong className="mr-auto">{team}</strong>
          <div className="flex flex-wrap gap-x-4">
            {team === a.team && year === a.year ? <span className="py-3">Roster A</span>
              : team === b.team && year === b.year ? <span className="py-3">Roster B</span> : <>
                <a href={href({ ...selection, a: team, yearA: year }, "compare")} aria-label={"Use as A · " + team} className={link}>Use as A</a>
                <a href={href({ ...selection, b: team, yearB: year }, "compare")} aria-label={"Use as B · " + team} className={link}>Use as B</a>
              </>}
            {years.length > 1 && <a aria-label={"Both years · " + team} className={link} href={href({ league: selection.league, a: team, b: team }, "compare")}>Both years</a>}
          </div>
        </li>)}</ul>
      {nav}
    </>}
  </section>;
}

function Summary({ report }: { report: RosterReport }) {
  const { a, b, shared, total, flagged, selection } = report;
  const reverse = { league: selection.league, a: b.team, yearA: b.year, b: a.team, yearB: a.year };
  return <section id="compare" tabIndex={-1} className={section}>
    <h2 className="text-xl font-bold">{selection.league === "NBA" ? "NBA" : "Men’s college basketball"} · Name overlap</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      {[a, b].map((side, i) => <div key={side.path} className="rounded-md bg-muted p-3">
        <h3 className="font-semibold">{i ? "B" : "A"} · {side.team} · {side.year}</h3>
        <p className="mt-1 tabular-nums">{shared} of {side.players.size} names shared ({(100 * shared / side.players.size).toFixed(1)}%)</p>
        <a className={link} href={side.path}>Open roster {i ? "B" : "A"}</a>
      </div>)}
    </div>
    <p className="tabular-nums">{total} distinct names · {flagged} listed on multiple teams in at least one selected season.</p>
    <div className="flex flex-wrap gap-x-5">
      <a className={link} href="#teams">Choose teams</a>
      <a className={link} href="#continuity">Review continuity</a>
      <a className={link} href={"/data/rosters/depth?" + new URLSearchParams(selection)}>Compare roster depth</a>
      <a className={link} href="#names">Explore names</a>
      <a className={link} href={href(reverse, "compare")}>Swap rosters</a>
      {samples.map((sample, i) => <a className={link} key={sample} href={href({ ...selection, sample }, "names")}>
        {sample} · {[a.players.size - shared, shared, b.players.size - shared][i]}
      </a>)}
    </div>
    <p className="text-muted-foreground">Names match only when spelling and punctuation agree exactly. Two people can share a name,
      and spelling may change. These counts cannot confirm identity, retention or transfers.</p>
  </section>;
}

function Names({ report, search }: { report: RosterReport; search: RosterSearch }) {
  const { a, b, selection, filters, rows } = report;
  const { offset, nav } = paginate({ params: filters, anchor: "names", value: search.namesPage, total: rows.length });
  return <section id="names" tabIndex={-1} className={section}>
    <p className="text-muted-foreground">A · {a.team} · {a.year}<br/>B · {b.team} · {b.year}</p>
    <h2 className="text-xl font-bold">Explore names</h2>
    <form action="/data/rosters#names" className="grid gap-3">
      <KeepSelection params={selection}/>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Player name
          <input name="name" className={input} type="search" maxLength={64} defaultValue={filters.get("name") ?? ""}/>
        </label>
        <label className="grid min-w-0 gap-1">Listed on
          <select name="sample" className={input} defaultValue={filters.get("sample") ?? ""}>
            <option value="">Either roster</option>{samples.map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="repeated" value="1" defaultChecked={filters.has("repeated")}/>Multiple teams in a season
      </label>
      <div className="flex flex-wrap gap-x-5">
        <button className={button} type="submit">Filter names</button>
        <a className={link} href={href(selection, "names")}>Clear filters</a>
      </div>
    </form>
    <p role="status">{rows.length} matching {rows.length === 1 ? "name" : "names"} · Summary counts use both complete rosters.</p>
    <p className="text-muted-foreground">A shared name does not establish that both records belong to the same person.</p>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={href(filters, "names")}>Link to filtered names</a>
      {rows.length > 0 && <a className={link} href={"/data/rosters/names.csv?" + filters} download>Download filtered CSV</a>}
    </div>
    <ul className="divide-y">{rows.slice(offset, offset + pageSize).map(row =>
      <li key={row.player} className="py-2">
        <strong>{row.player}</strong> · {row.group}
        {row.flagged && <p className="text-muted-foreground">Teams listing this name · {a.year} ({row.countA})
          {a.year !== b.year && " · " + b.year + " (" + row.countB + ")"}</p>}
        <div className="flex flex-wrap gap-x-4">
          {row.refA && <a className={link} aria-label={"Record A · " + row.player} href={rosterRecord(row.refA)}>Record A</a>}
          {row.refB && <a className={link} aria-label={"Record B · " + row.player} href={rosterRecord(row.refB)}>Record B</a>}
        </div>
      </li>)}</ul>
    {nav}
    <div className="flex flex-wrap items-center gap-x-4 border-t">
      {[...new Set([a.season, b.season])].map(({ year, slug, source }) =>
        <a key={year} className={link} href={"/data/quality?" + new URLSearchParams({ dataset: slug, season: year })}>
          Verify {source.file}
        </a>)}
      <a className={link} href={license}>ESPN via SportsDataverse · CC BY 4.0</a>
    </div>
  </section>;
}

function Overlap({ report, expanded }: { report: RosterReport; expanded: boolean }) {
  const teams = rosterOverlap(report);
  if (!teams.length) return null;
  const next = new URLSearchParams(report.filters);
  if (!expanded) next.set("overlap", "all");
  const percent = (value: number | null) => value === null ? "Unavailable" : (value * 100).toFixed(1) + "%";
  return <section className={section} id="overlap" aria-labelledby="overlap-title">
    <h2 className="text-xl font-bold" id="overlap-title">Name overlap across the league</h2>
    <p>{teams.length} teams listed in both {report.a.year} and {report.b.year}. Each team is compared with itself.
      Rank uses shared names divided by all distinct names before rounding. Ties share a rank.
      The second estimate removes names listed on multiple teams in either season. Neither verifies player identity.</p>
    <ul className="divide-y">{teams.filter(t => [report.a.team, report.b.team].includes(t.team)).map(t =>
      <li key={t.team} className="py-2">
        <b>{t.team} · Rank {t.rank} · {percent(t.overlap)}</b> ({t.both} of {t.distinct} names)<br />
        Only in {t.first} · {t.only_first} · Only in {t.second} · {t.only_second}<br />
        Excluding {t.excluded} multi-team names · {percent(t.single_team_overlap)} ({t.single_team_shared} of {t.single_team_distinct})
      </li>)}</ul>
    <div>
      <a className={link} href={href(next, "overlap")}>
        {expanded ? "Hide league comparison" : "Compare all teams by name overlap"}
      </a>
      {expanded && <ul>{teams.map(t => <li key={t.team}>
        <a href={t.url} className={link}>Rank {t.rank} · {t.team} · {percent(t.overlap)}</a>
      </li>)}</ul>}
    </div>
    <a className={link} href={"/data/rosters/names.csv?" + new URLSearchParams({ ...report.selection, detail: "overlap" })} download>
      Download team overlap (CSV)
    </a>
  </section>;
}

export default async function RostersPage({ searchParams }: { searchParams: Promise<RosterSearch> }) {
  const search = await searchParams;
  const report = compareRosters(search);
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="Roster comparison">Compare names across two NBA seasons or two men’s college teams.
      The college archive covers 2025 only.</PageHeader>
    <nav aria-label="Roster examples" className="flex flex-wrap gap-x-5 text-sm">
      <a className={link} href="/data/rosters">NBA · Boston 2025 and 2026</a>
      <a className={link} href="/data/rosters?league=MBB">College · Charleston and James Madison</a>
    </nav>
    {report ? <>
      <Summary report={report}/>
      <Continuity report={report}/>
      <Overlap report={report} expanded={search.overlap === "all"}/>
      <TeamFinder report={report} search={search}/>
      <Names report={report} search={search}/>
    </> : <p role="alert">Choose an example above to compare two different rosters from the same league.</p>}
  </div>;
}
