import { records } from "./publicLookup.ts";
import { datasets, license } from "./publicData.ts";
import { SITE } from "./metadata.ts";
import { csv } from "./workspaceQuery.ts";

export type RosterSearch = Record<string, string | string[] | undefined>;
export const samples = ["A only", "Both", "B only"];
const defaults = {
  NBA: { a: "Boston Celtics", yearA: "2025", b: "Boston Celtics", yearB: "2026" },
  MBB: { a: "Charleston Cougars", yearA: "2025", b: "James Madison Dukes", yearB: "2025" },
};

// Each entry belongs to one published league and season. Keep exact display
// names intact when joining. A shared spelling is never evidence of a transfer.
const archive = datasets.filter(d => d.slug.endsWith("-rosters")).flatMap(dataset =>
  dataset.releases.map(source => {
    const teams = new Map<string, Map<string, string>>();
    const listings = new Map<string, Set<string>>();
    for (const record of records) {
      if (record.kind !== "Player" || record.league !== dataset.league || record.season !== source.year) continue;
      const team = record.teams[0], name = record.name;
      const players = teams.get(team) ?? new Map<string, string>();
      players.set(name, record.ref);
      teams.set(team, players);
      const clubs = listings.get(name) ?? new Set<string>();
      clubs.add(team);
      listings.set(name, clubs);
    }
    return { source, teams, listings, slug: dataset.slug, league: dataset.league, year: String(source.year) };
  }));

function roster(league: string, team: string, year: string) {
  const season = archive.find(s => s.league === league && s.year === year);
  const players = season?.teams.get(team);
  if (!season || !players) return null;
  const path = "/data/lookup?" + new URLSearchParams({ league, season: year, team, exact: "1", kind: "Player" }) + "#results";
  return { team, year, players, season, path };
}

const fold = (value: string) => value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const alpha = new Intl.Collator("en-US");

export function compareRosters(input: RosterSearch | URLSearchParams) {
  function read(key: string, fallback = "") {
    const raw = input instanceof URLSearchParams ? input.getAll(key) : input[key];
    if (Array.isArray(raw)) return raw.length > 1 ? null : raw[0] ?? fallback;
    return typeof raw === "string" ? raw : fallback;
  }
  const league = read("league", "NBA");
  if (league !== "NBA" && league !== "MBB") return null;
  const start = defaults[league];
  const a = roster(league, read("a", start.a) ?? "", read("yearA", start.yearA) ?? "");
  const b = roster(league, read("b", start.b) ?? "", read("yearB", start.yearB) ?? "");
  if (!a || !b || (a.team === b.team && a.year === b.year)) return null;
  const sample = read("sample"), name = read("name"), repeated = read("repeated");
  if (sample === null || (sample && !samples.includes(sample)) || name === null || name.length > 64 ||
    (repeated !== "" && repeated !== "1")) return null;

  const selection = { league, a: a.team, yearA: a.year, b: b.team, yearB: b.year };
  const filters = new URLSearchParams(selection);
  if (sample) filters.set("sample", sample);
  if (name.trim()) filters.set("name", name.trim());
  if (repeated) filters.set("repeated", repeated);
  const term = fold(name);
  const all = [...new Set([...a.players.keys(), ...b.players.keys()])].sort(alpha.compare).map(player => {
    const refA = a.players.get(player), refB = b.players.get(player);
    const countA = a.season.listings.get(player)?.size ?? 0;
    const countB = b.season.listings.get(player)?.size ?? 0;
    return {
      player, refA, refB, countA, countB, flagged: countA > 1 || countB > 1,
      group: refA && refB ? "Both" : refA ? "A only" : "B only",
    };
  });
  const rows = all.filter(row => (!sample || row.group === sample) &&
    (!repeated || row.flagged) && fold(row.player).includes(term));
  const shared = all.filter(row => row.group === "Both").length;
  const years = archive.filter(s => s.league === league).map(s => s.year);
  return { a, b, years, selection, filters, rows, shared, flagged: all.filter(row => row.flagged).length, total: all.length };
}

export type RosterReport = NonNullable<ReturnType<typeof compareRosters>>;

/** Compare sets of spellings, independent of name filters or the order of seasons. */
export function rosterOverlap({ a, b, selection }: RosterReport) {
  if (a.year === b.year) return [];
  const rows = [...a.season.teams.keys()].flatMap(team => {
    if (!b.season.teams.has(team)) return [];
    const pair = compareRosters({ ...selection, a: team, b: team })!;
    const unflagged = pair.rows.filter(r => !r.flagged);
    const shared = unflagged.filter(r => r.group === "Both").length;
    return [{
      team, first: a.year, second: b.year, both: pair.shared, distinct: pair.total,
      only_first: pair.a.players.size - pair.shared, only_second: pair.b.players.size - pair.shared,
      overlap: pair.shared / pair.total, excluded: pair.flagged, single_team_shared: shared,
      single_team_distinct: unflagged.length, single_team_overlap: unflagged.length ? shared / unflagged.length : null,
      url: "/data/rosters?" + new URLSearchParams(pair.selection) + "#compare",
    }];
  }).sort((x, y) => y.overlap - x.overlap || alpha.compare(x.team, y.team));
  return rows.map(row => ({ rank: 1 + rows.findIndex(r => r.overlap === row.overlap), ...row }));
}

export function findRosters(report: RosterReport, year: string, team: string) {
  const season = archive.find(s => s.league === report.selection.league && s.year === year);
  if (!season || team.length > 64) return [];
  const term = fold(team);
  return [...season.teams.keys()].filter(t => fold(t).includes(term)).sort(alpha.compare);
}

export function rosterRecord(ref: string) {
  return "/data/lookup?record=" + ref + "#record";
}

export function rosterCsv(search: URLSearchParams) {
  const report = compareRosters(search);
  if (search.has("detail")) {
    if (!report || search.getAll("detail").length !== 1 || search.get("detail") !== "overlap" ||
        ["name", "sample", "repeated"].some(k => search.has(k))) return null;
    const teams = rosterOverlap(report);
    if (!teams.length) return null;
    return csv(teams.map(r => ({
      ...r, url: SITE + r.url, league: report.selection.league, match_basis: "Exact spelling only. Identity unverified.",
      source_a: report.a.season.source.url, sha256_a: report.a.season.source.sha256,
      source_b: report.b.season.source.url, sha256_b: report.b.season.source.sha256,
      attribution: "ESPN via SportsDataverse", license,
    })));
  }
  if (!report?.rows.length) return null;
  const { a, b, rows } = report;
  return csv(rows.map(row => ({
    league: report.selection.league, roster_a: a.team, season_a: a.year, roster_b: b.team, season_b: b.year,
    exact_name: row.player, listed_on: row.group, multiple_team_listings: row.flagged,
    match_basis: "Exact spelling only. Identity unverified.",
    teams_in_season_a: row.countA, teams_in_season_b: row.countB,
    row_a: row.refA ? SITE + rosterRecord(row.refA) : null, row_b: row.refB ? SITE + rosterRecord(row.refB) : null,
    source_a: a.season.source.url, source_b: b.season.source.url,
    attribution: "ESPN via SportsDataverse", license,
  })));
}
