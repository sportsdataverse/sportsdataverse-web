import { createHash } from "node:crypto";
import lookup from "../content/publicLookup.json" with { type: "json" };
import supplement from "../content/rosterListings.json" with { type: "json" };
import { records } from "./publicLookup.ts";
import type { RosterReport } from "./rosterComparison.ts";

type Side = RosterReport["a"];
export type Listing = {
  team: string; name: string; ref: string; position: string; group: number;
};
const sources: Record<string, string> = supplement.sources;
const players = records.filter(r => r.kind === "Player");
const aligned = createHash("sha256").update(JSON.stringify(lookup.rosters)).digest("hex") === supplement.lookup
  && players.length === supplement.rows.length;
const seasons = new Map<string, Listing[]>();
if (aligned) {
  players.forEach(({ league, season, name, ref, teams }, index) => {
    const key = league + "-" + season;
    const rows = seasons.get(key) ?? [];
    for (const [position, group] of supplement.rows[index] as [string, number][]) {
      rows.push({ team: teams[0], name, ref, position, group });
    }
    seasons.set(key, rows);
  });
}

function listings(side: Side) {
  const key = side.season.league + "-" + side.year;
  if (sources[key] !== side.season.source.sha256) return null;
  const all = seasons.get(key);
  if (!all) return null;
  const selected = all.filter(r => r.team === side.team);
  const clubs = [...side.season.teams.keys()];
  const multiTeam = [...side.season.listings].filter(([, teams]) => teams.size > 1);
  const collision = multiTeam.find(([, teams]) => teams.has(side.team)) ?? multiTeam[0];
  return {
    all, selected, clubs, multiTeam: multiTeam.length, collision,
    repeats: all.length - new Set(all.map(r => r.ref)).size,
    missing: all.filter(r => !r.position).length,
    excluded: side.season.source.rowCount - all.length,
  };
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ");

export function spellingPreview(a: string[], b: string[]) {
  const variants = new Map<string, Set<string>>();
  for (const value of [...a, ...b]) {
    const key = fold(value);
    const names = variants.get(key) ?? new Set<string>();
    names.add(value);
    variants.set(key, names);
  }
  const other = new Set(b.map(fold));
  return {
    normalized: new Set(a.map(fold).filter(v => other.has(v))).size,
    variants: [...variants.values()].filter(names => names.size > 1),
  };
}

export function continuity({ a, b }: RosterReport) {
  const first = listings(a), second = listings(b);
  if (!first || !second) return null;
  const positions = [...new Set([...first.selected, ...second.selected].map(row => row.position))].filter(Boolean).sort();
  const groups = positions.map(position => {
    const names = (rows: Listing[]) => new Set(rows.filter(row => row.position === position).map(row => row.name));
    const left = names(first.selected), right = names(second.selected);
    return { position, a: left.size, b: right.size, shared: [...left].filter(value => right.has(value)).length };
  });
  const sides = [first, second].map((data, index) => ({
    ...data, side: index ? b : a, absent: (index ? first : second).clubs.filter(team => !data.clubs.includes(team)),
  }));
  return { sides, groups, ...spellingPreview([...a.players.keys()], [...b.players.keys()]) };
}
