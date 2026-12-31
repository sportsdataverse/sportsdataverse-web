import { continuity, type Listing } from "./rosterListings.ts";
import { compareRosters, rosterRecord } from "./rosterComparison.ts";
import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { csv } from "./workspaceQuery.ts";

type Sides = NonNullable<ReturnType<typeof continuity>>["sides"];
function index(rows: Listing[]) {
  const groups = new Map<number, Listing[]>(), references = new Map<string, number>();
  for (const row of rows) {
    const members = groups.get(row.group) ?? [];
    members.push(row);
    groups.set(row.group, members);
    references.set(row.ref, (references.get(row.ref) ?? 0) + 1);
  }
  return { groups, references };
}

// A group encodes equality inside this checked edition. It is neither an
// external identifier nor a reusable key for future releases.
export function identityAudit(sides: Sides) {
  const [a, b] = sides;
  const namespace = a.side.season.source.url.split("/").at(-2);
  if (!namespace || !["espn_nba_rosters", "espn_mens_college_basketball_rosters"].includes(namespace)
      || namespace !== b.side.season.source.url.split("/").at(-2)) return null;
  const edition = namespace + " v1 · " + sides.map(x => x.side.season.source.sha256.slice(0, 12)).sort().join(" / ");
  const indexes = sides.map(s => index(s.all));
  const uses = index(a.all === b.all ? a.all : [...a.all, ...b.all]).groups;
  const classified = sides.map(({ side, selected }, i) => {
    const { groups, references } = indexes[i];
    return selected.map(row => {
      const group = groups.get(row.group)!;
      const duplicate = group.filter(r => r.team === row.team).length > 1;
      const multi = row.group > 0 && group.some(r => r.team !== row.team);
      const conflict = row.group > 0 && uses.get(row.group)!.some(r => r.name !== row.name);
      const reason = !row.group ? "Missing approved identifier"
        : duplicate ? "Duplicate identifier on one team"
        : references.get(row.ref)! > 1 ? "Ambiguous name on one team"
        : conflict ? "Different spellings for one identifier" : "";
      return { row, side, multi, conflict, reason };
    });
  });
  const audit = classified.map((rows, i) => rows.map(item => {
    const other = classified[1 - i].filter(t => item.row.group && t.row.group === item.row.group);
    const match = !item.reason && other.length === 1 && !other[0].reason ? other[0].row.ref : null;
    const reason = item.reason || (match ? "Same ESPN roster identifier"
      : other.length ? "Ambiguous opposite listing" : "No matching identifier on opposite roster");
    return { ...item, eligible: !item.reason, match, reason };
  }));
  return { edition, audit, confirmed: audit[0].filter(item => item.match).length,
    eligible: audit.map(rows => rows.filter(item => item.eligible).length) };
}

export function identityCsv(params: URLSearchParams) {
  if ([...params.keys()].some(k => !["league", "a", "b", "yearA", "yearB"].includes(k))) return null;
  const report = compareRosters(params);
  const data = report && continuity(report);
  const result = data && identityAudit(data.sides);
  if (!result) return null;
  return csv(result.audit.flatMap((rows, i) => rows.map(({ row, side, match, reason, multi, eligible, conflict }) => ({
    roster: i ? "B" : "A", team: side.team, season: side.year,
    reference: SITE + rosterRecord(row.ref), paired_reference: match ? SITE + rosterRecord(match) : null,
    eligible, reason, multiple_teams: multi, conflicting_spellings: conflict, edition: result.edition,
    source: side.season.source.url, sha256: side.season.source.sha256,
    attribution: "ESPN via SportsDataverse", license,
  }))));
}
