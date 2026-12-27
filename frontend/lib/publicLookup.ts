import { createHash } from "node:crypto";
import snapshot from "../content/publicLookup.json" with { type: "json" };
import { LOOKUP_SPORTS } from "../content/lookups.ts";

export const leagues = LOOKUP_SPORTS.filter(s => ["nba", "mbb"].includes(s.key)).map(s => s.label);
type Kind = "Player" | "Team" | "Game";
type Item = {
  kind: Kind; name: string; league: string; season: number; teams: string[]; date?: string; scores?: number[];
};
function historicalRows() {
  const records: Item[] = [];
  for (const [league, season, team, players] of snapshot.rosters as [string, number, string, string[]][]) {
    records.push({ kind: "Team", name: team, league, season, teams: [team] });
    for (const name of players) records.push({ kind: "Player", name, league, season, teams: [team] });
  }
  for (const [season, date, away, home, roadScore, homeScore] of snapshot.games as [number,string,string,string,number,number][]) {
    records.push({
      kind: "Game", name: away + " at " + home, league: "NBA", season, date,
      teams: [away, home], scores: [roadScore, homeScore],
    });
  }
  // These locate public records only. Do not create canonical player or game IDs from a name.
  return records.map(item => ({
    ...item, ref: createHash("sha256").update(JSON.stringify(item)).digest("hex").slice(0, 16),
  }));
}

export const records = historicalRows();
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export function lookup(params: URLSearchParams) {
  const term = fold(params.get("q") ?? "");
  const team = fold(params.get("team") ?? "");
  const date = params.get("date");
  const kind = params.get("kind");
  const season = params.get("season");
  const league = params.get("league");
  return records.filter(r =>
    (!league || r.league === league) && (!season || String(r.season) === season)
    && (!kind || kind === r.kind) && (!date || date === r.date)
    && (!term || fold(r.name).includes(term))
    && (!team || r.teams.some(name => fold(name).includes(team))));
}
