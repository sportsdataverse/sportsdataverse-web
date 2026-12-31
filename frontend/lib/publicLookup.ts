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

// The page and download must apply the same bounds, key order and handling
// of duplicate parameters. A record or page never limits an export.
type Search = Record<string, string | string[] | undefined>;
export function lookupFilters(search: Search | URLSearchParams) {
  const params = new URLSearchParams();
  for (const key of ["q", "league", "team", "season", "date", "kind", "exact", "opponent", "side", "result", "close", "sort"]) {
    const raw = search instanceof URLSearchParams ? search.get(key) : search[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value) params.set(key, value.slice(0, 120));
  }
  return params;
}

export function gameFilterIssue(params: URLSearchParams) {
  const side = params.get("side"), result = params.get("result"), close = params.get("close");
  if (!side && !result && !close) return null;
  if ((side && !["Home", "Away"].includes(side)) || (result && !["Win", "Loss", "Tie"].includes(result))
    || (close && close !== "1")) return "Choose a listed game filter or clear filters.";
  if ((params.get("kind") && params.get("kind") !== "Game") || (params.get("league") && params.get("league") !== "NBA"))
    return "Game filters require NBA games. Clear the record type and league or choose Game and NBA.";
  if (side || result) {
    const team = fold(params.get("team") ?? "");
    if (params.get("exact") !== "1" || !opponents.some(name => fold(name) === team))
      return "Enter a full NBA team name and check Exact team to filter by designation or result.";
  }
  return null;
}

export function gameResult(scores: [number, number], side: number) {
  const diff = scores[side] - scores[1 - side];
  return diff > 0 ? "Win" : diff < 0 ? "Loss" : "Tie";
}

export function lookup(params: URLSearchParams) {
  if (gameFilterIssue(params)) return [];
  const term = fold(params.get("q") ?? "");
  const team = fold(params.get("team") ?? "");
  const exact = params.get("exact") === "1";
  const opponent = params.get("opponent");
  const date = params.get("date");
  const kind = params.get("kind");
  const season = params.get("season");
  const league = params.get("league");
  const sort = params.get("sort");
  const side = params.get("side"), result = params.get("result"), close = params.get("close");

  const matches: LookupRecord[] = [];
  for (const { record: r, name, teams } of index) {
    if ((league && r.league !== league) || (season && String(r.season) !== season)
      || (kind && kind !== r.kind) || (date && date !== r.date) || (term && !name.includes(term))) continue;
    // Team and opponent must match opposite sides, regardless of venue.
    if ((opponent || side || result || close) && r.kind !== "Game") continue;
    if ((team || opponent) && !teams.some((value, i) =>
      (!team || (exact ? value === team : value.includes(team))) &&
      (!opponent || r.teams[1 - i] === opponent))) continue;
    // Away is always the first side in the public schedule, even at neutral sites.
    if (side && teams[side === "Home" ? 1 : 0] !== team) continue;
    if (result || close) {
      if (!hasScore(r.scores)) continue;
      if (close && Math.abs(r.scores[0] - r.scores[1]) > 3) continue;
      if (result && gameResult(r.scores, teams.indexOf(team)) !== result) continue;
    }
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
  return !!scores && scores.length === 2 && Number.isSafeInteger(scores[0]) && scores[0] >= 0
    && Number.isSafeInteger(scores[1]) && scores[1] >= 0;
}

// Attribute scores only for exact matches. A partial name can span multiple teams.
function teamGames<T extends Item>(matches: T[], params: URLSearchParams) {
  const team = fold(params.get("team") ?? "");
  if (!team || params.get("exact") !== "1") return null;
  let name = "", unavailable = 0;
  const games = matches.flatMap(game => {
    if (game.kind !== "Game") return [];
    const side = game.teams.findIndex(value => fold(value) === team);
    if (side < 0) return [];
    name = game.teams[side];
    if (!hasScore(game.scores)) {
      unavailable++;
      return [];
    }
    const points = game.scores[side], against = game.scores[1 - side];
    return [{
      game, side, points, against, result: gameResult(game.scores, side),
      opponent: game.teams[1 - side], margin: points - against,
    }];
  });
  return name ? { name, games, unavailable } : null;
}

function totals({ name, games, unavailable }: NonNullable<ReturnType<typeof teamGames>>) {
  let wins = 0, losses = 0, ties = 0, scored = 0, allowed = 0;
  for (const row of games) {
    scored += row.points;
    allowed += row.against;
    if (row.result === "Win") wins++;
    else if (row.result === "Loss") losses++;
    else ties++;
  }
  return { name, games: games.length, wins, losses, ties, scored, allowed, unavailable };
}

export function gameSummary(matches: Item[], params: URLSearchParams) {
  const team = teamGames(matches, params);
  return team && totals(team);
}

export function scoringRates(summary: ReturnType<typeof gameSummary>) {
  if (!summary?.games) return null;
  const { scored, allowed, games } = summary;
  const net = scored - allowed;
  return { net, points: scored / games, against: allowed / games, margin: net / games };
}

// Analyze the full filtered set, independent of result order and pagination.
// Same-day games keep snapshot order. Only dated scores establish chronology.
export function teamReport(matches: LookupRecord[], params: URLSearchParams) {
  const team = teamGames(matches, params);
  if (!team) return null;
  const summary = totals(team);
  const games = team.games.sort((a, b) => (a.game.date ?? "").localeCompare(b.game.date ?? ""));
  const dated = games.filter(g => g.game.date);
  const recent = dated.slice(-5);
  const result = dated.at(-1)?.result;
  let streak = 0;
  while (streak < dated.length && dated[dated.length - 1 - streak].result === result) streak++;

  function sample(label: string, rows: typeof games) {
    if (!rows.length) return [];
    const stats = rows === games ? summary : totals({ name: summary.name, games: rows, unavailable: 0 });
    const years = [...new Set(rows.map(r => r.game.season))].sort();
    const from = rows.find(r => r.game.date)?.game.date, through = rows.at(-1)?.game.date;
    return [{ label, totals: stats, margin: scoringRates(stats)!.margin, years, from, through }];
  }
  const windows = [
    ...sample("All", games), ...sample("Last " + recent.length, recent),
    ...sample("Home", games.filter(g => g.side === 1)), ...sample("Away", games.filter(g => g.side === 0)),
  ];
  // Prefer the most recent game when margins tie.
  let biggestWin, biggestLoss;
  for (const g of dated) {
    if (g.margin > 0 && (!biggestWin || g.margin >= biggestWin.margin)) biggestWin = g;
    if (g.margin < 0 && (!biggestLoss || g.margin <= biggestLoss.margin)) biggestLoss = g;
  }
  // Every matched score belongs to exactly one band, including ties.
  const bands = [[0, 3], [4, 9], [10, 19], [20, Infinity]].flatMap(([low, high]) => {
    const rows = games.filter(r => Math.abs(r.margin) >= low && Math.abs(r.margin) <= high);
    if (!rows.length) return [];
    const stats = totals({ name: team.name, games: rows, unavailable: 0 });
    const net = stats.scored - stats.allowed;
    const rest = games.length - rows.length;
    const latest = rows.at(-1)!.game;
    return [{
      band: Number.isFinite(high) ? low + "–" + high : low + "+",
      games: rows.length, share: rows.length / games.length,
      wins: stats.wins, losses: stats.losses, ties: stats.ties,
      home: rows.filter(r => r.side === 1).length, away: rows.filter(r => r.side === 0).length,
      points_for: stats.scored, points_against: stats.allowed, net, average: net / rows.length,
      without_band: rest ? (summary.scored - summary.allowed - net) / rest : null,
      last_date: latest.date, last_record: latest.date ? latest.ref : null,
      years: [...new Set(rows.map(r => r.game.season))].sort().join(" "),
    }];
  });
  return { summary, windows, bands, form: recent.map(g => g.result), result, streak, biggestWin, biggestLoss };
}
