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

// Keep normalized values out of the records used for permanent links.
export type LookupRecord = (typeof records)[number];
const index = records.map(record => ({
  record, name: fold(record.name), teams: record.teams.map(fold),
}));
export const opponents = [...new Set(records.filter(r => r.kind === "Game").flatMap(r => r.teams))].sort();

export function lookup(params: URLSearchParams) {
  const term = fold(params.get("q") ?? "");
  const team = fold(params.get("team") ?? "");
  const exact = params.get("exact") === "1";
  const opponent = params.get("opponent");
  const date = params.get("date");
  const kind = params.get("kind");
  const season = params.get("season");
  const league = params.get("league");
  const sort = params.get("sort");

  const matches: LookupRecord[] = [];
  for (const { record: r, name, teams } of index) {
    if ((league && r.league !== league) || (season && String(r.season) !== season)
      || (kind && kind !== r.kind) || (date && date !== r.date) || (term && !name.includes(term))) continue;
    // Team and opponent must match opposite sides, regardless of venue.
    if (opponent && r.kind !== "Game") continue;
    if ((team || opponent) && !teams.some((value, i) =>
      (!team || (exact ? value === team : value.includes(team))) &&
      (!opponent || r.teams[1 - i] === opponent))) continue;
    matches.push(r);
  }
  if (sort === "oldest" || sort === "newest") {
    // ISO dates sort lexically. Ties retain snapshot order, followed by undated records.
    const direction = sort === "oldest" ? 1 : -1;
    matches.sort((a, b) => a.date && b.date
      ? direction * a.date.localeCompare(b.date) : Number(!!b.date) - Number(!!a.date));
  }
  return matches;
}

export function hasScore(scores: number[] | undefined): scores is [number, number] {
  return !!scores && scores.length === 2 && scores.every(n => Number.isSafeInteger(n) && n >= 0);
}

// Attribute scores only for exact matches. A partial name can span multiple teams.
export function gameSummary(matches: Item[], params: URLSearchParams) {
  const team = fold(params.get("team") ?? "");
  if (!team || params.get("exact") !== "1") return null;
  let name = "", wins = 0, losses = 0, ties = 0, scored = 0, allowed = 0, unavailable = 0;
  for (const game of matches) {
    if (game.kind !== "Game") continue;
    const side = game.teams.findIndex(value => fold(value) === team);
    if (side < 0) continue;
    name = game.teams[side];
    if (!hasScore(game.scores)) {
      unavailable++;
      continue;
    }
    const points = game.scores[side], against = game.scores[1 - side];
    scored += points;
    allowed += against;
    if (points > against) wins++;
    else if (points < against) losses++;
    else ties++;
  }
  return name ? { name, games: wins + losses + ties, wins, losses, ties, scored, allowed, unavailable } : null;
}
