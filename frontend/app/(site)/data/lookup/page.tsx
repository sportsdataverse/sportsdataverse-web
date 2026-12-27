import Link from "next/link";
import PublicDataPage, { control, panel, textLink } from "@components/site/PublicDataPage";
import { datasets, license } from "@lib/publicData";
import { leagues, lookup, records } from "@lib/publicLookup";

export const metadata = { title: "Basketball lookup" };

export default async function LookupPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  const input = await searchParams;
  for (const key of ["q", "league", "team", "season", "date", "kind", "page", "record"]) {
    const value = input[key];
    if (typeof value === "string" && value) params.set(key, value.slice(0, 120));
  }
  const selected = records.find(r => r.ref === params.get("record"));
  params.delete("record");
  const source = selected && datasets.find(d => d.slug === (selected.kind === "Game"
    ? "nba-schedule" : selected.league.toLowerCase() + "-rosters"))?.releases.find(r => r.year === selected.season);
  const results = lookup(params);
  const size = 20;
  const page = Math.min(Math.max(1, Math.floor(Number(params.get("page"))) || 1), Math.ceil(results.length / size) || 1);
  function href(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    return "/data/lookup?" + next;
  }
  function filter(name: string, label: string, choices: string[]) {
    return <label className="grid gap-1">{label}
      <select name={name} className={control} defaultValue={params.get(name) ?? ""}>
        <option value="">All</option>{choices.map(value => <option key={value}>{value}</option>)}
      </select>
    </label>;
  }
  return <PublicDataPage current="lookup" title="Basketball lookup"
    intro="Find a roster entry, team or final score. Try AJ Smith to compare two players with the same name.">
    <form key={params.toString()} action="/data/lookup" className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1">Name or matchup<input name="q" type="search" className={control}
          defaultValue={params.get("q") ?? ""} placeholder="AJ Smith" maxLength={120}/></label>
        {filter("kind", "Record type", ["Player", "Team", "Game"])}
        {filter("league", "League", leagues)}
        <label className="grid gap-1">Team<input name="team" className={control}
          defaultValue={params.get("team") ?? ""} placeholder="Hawks" maxLength={120}/></label>
        {filter("season", "Season", ["2026", "2025", "2024"])}
        <label className="grid gap-1">Game date · finals only<input name="date" type="date" className={control}
          defaultValue={params.get("date") ?? ""}/></label>
      </div>
      <div className="flex items-center gap-4">
        <button type="submit" className="rounded-md bg-primary px-5 py-2 font-semibold text-primary-foreground">Search</button>
        <Link href="/data/lookup" className={textLink}>Clear filters</Link>
      </div>
      <p className="text-muted-foreground">Completed NBA games from 2024–26, NBA rosters from 2025–26 and men’s college rosters from 2025.
        Record links identify public rows. These files do not supply canonical SDV identifiers.</p>
    </form>
    {selected && source && <section id="record" className={panel}>
      <h2 className="text-xl font-bold">{selected.name}</h2>
      <p>{selected.league} · {selected.season} · {selected.kind} · {selected.date ?? selected.teams[0]}
        {selected.scores && " · " + selected.scores.join(" – ")}</p>
      <div className="flex flex-wrap gap-4 text-sm">
        <Link className={textLink} href={"/data/lookup?record=" + selected.ref + "#record"}>Permanent record link</Link>
        <a href={source.url} className={textLink}>Source · {source.file}</a>
        {selected.kind === "Team" && <Link className={textLink} href={"/data/lookup?" + new URLSearchParams({
          team: selected.name, season: String(selected.season), kind: "Player", league: selected.league,
        })}>View roster</Link>}
      </div>
    </section>}
    {input.record && !selected && <p role="alert">Record unavailable in this public snapshot.</p>}
    <section className={panel}>
      <h2 className="font-semibold">{results.length.toLocaleString("en-US")} records</h2>
      {!results.length && <p>Try a different season or remove the date to include rosters.</p>}
      <ul className="divide-y">{results.slice((page-1)*size, page*size).map(r => <li key={r.ref}>
        <Link className="flex flex-wrap items-center justify-between gap-1 py-3 hover:text-primary" prefetch={false}
          href={href("record", r.ref) + "#record"}>
          <span className={textLink}>{r.name}</span>
          <span className="text-sm">{r.league} · {r.season} · {r.kind}
            {r.kind === "Player" && " · " + r.teams[0]}{r.date && " · " + r.date}{r.scores && " · " + r.scores.join(" – ")}</span>
        </Link>
      </li>)}</ul>
      {results.length > size && <nav aria-label="Results" className="flex gap-5 text-sm">
        {page > 1 && <Link className={textLink} href={href("page", String(page-1))}>Previous</Link>}
        Page {page} of {Math.ceil(results.length/size)}
        {page*size < results.length && <Link className={textLink} href={href("page", String(page+1))}>Next</Link>}
      </nav>}
      <p className="text-sm text-muted-foreground">Selected ESPN records via SportsDataverse ·{" "}
        <a href={license} className={textLink}>CC BY 4.0</a></p>
    </section>
  </PublicDataPage>;
}
