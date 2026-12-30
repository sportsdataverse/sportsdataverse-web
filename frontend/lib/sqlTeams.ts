import type { Row } from "./workspaceQuery.ts";

// Pairs of ESPN codes and schedule names common to the six reviewed files.
// Keep the full lookup snapshot (players and games) out of the browser bundle.
export const sqlTeams = [
  ["ATL", "Atlanta Hawks"], ["BOS", "Boston Celtics"], ["BKN", "Brooklyn Nets"],
  ["CHA", "Charlotte Hornets"], ["CHI", "Chicago Bulls"], ["CLE", "Cleveland Cavaliers"],
  ["DAL", "Dallas Mavericks"], ["DEN", "Denver Nuggets"], ["DET", "Detroit Pistons"],
  ["GS", "Golden State Warriors"], ["HOU", "Houston Rockets"], ["IND", "Indiana Pacers"],
  ["LAC", "LA Clippers"], ["LAL", "Los Angeles Lakers"], ["MEM", "Memphis Grizzlies"],
  ["MIA", "Miami Heat"], ["MIL", "Milwaukee Bucks"], ["MIN", "Minnesota Timberwolves"],
  ["NO", "New Orleans Pelicans"], ["NY", "New York Knicks"], ["OKC", "Oklahoma City Thunder"],
  ["ORL", "Orlando Magic"], ["PHI", "Philadelphia 76ers"], ["PHX", "Phoenix Suns"],
  ["POR", "Portland Trail Blazers"], ["SAC", "Sacramento Kings"], ["SA", "San Antonio Spurs"],
  ["TOR", "Toronto Raptors"], ["UTAH", "Utah Jazz"], ["WSH", "Washington Wizards"],
].map(([code, name]) => ({ code, name }));

// gamesPlayed in both SHA-pinned 2026 releases, verified against all 30
// schedule names. A year in the filename does not imply equal samples.
const games2026 = new Map<string, number>([
  ["ATL", 6], ["BOS", 7], ["BKN", 82], ["CHA", 82], ["CHI", 82], ["CLE", 18],
  ["DAL", 82], ["DEN", 6], ["DET", 14], ["GS", 82], ["HOU", 6], ["IND", 82],
  ["LAC", 82], ["LAL", 10], ["MEM", 82], ["MIA", 82], ["MIL", 82], ["MIN", 12],
  ["NO", 82], ["NY", 14], ["OKC", 14], ["ORL", 7], ["PHI", 11], ["PHX", 4],
  ["POR", 5], ["SAC", 82], ["SA", 17], ["TOR", 7], ["UTAH", 82], ["WSH", 82],
]);

export function sampleNote(file: string, firstCode: string, secondCode: string): string {
  if (file !== "2026.csv" && file !== "2026.parquet") return "";
  const a = games2026.get(firstCode), b = games2026.get(secondCode);
  if (!a || !b) return "The 2026 file reports 4–82 games per team. Season totals may not be comparable.";
  return `Reported games in 2026 · ${firstCode} ${a} · ${secondCode} ${b}. ` +
    (a === b ? "Other teams may cover different numbers of games." : "Season totals may not be comparable.");
}

export const measures = [
  { id: "rebounds", name: "Total rebounds", stat: "totalRebounds", column: "rebounds", digits: 0 },
  { id: "scoring", name: "Points per game", stat: "avgPoints", column: "points_per_game", digits: 2 },
  { id: "assists", name: "Assists per turnover", stat: "assistTurnoverRatio", column: "assist_turnover_ratio", digits: 3 },
];

// Only interpolate entries from the lists above. Each file contains one row
// per team for these measures. A missing observation must never become zero.
export function teamExample(metric: unknown, first: unknown, second: unknown) {
  const measure = measures.find(m => m.id === metric);
  const team = sqlTeams.find(t => t.code === first);
  const opponent = sqlTeams.find(t => t.code === second);
  if (!measure || !team || !opponent || team === opponent) return null;
  const sql = `SELECT team_abbreviation AS team, value AS ${measure.column}
FROM stats
WHERE stat_name = '${measure.stat}'
AND team_abbreviation IN ('${team.code}', '${opponent.code}')
ORDER BY ${measure.column} DESC, team`;
  return { id: "compare", name: "Compare two teams", sql, pair: { measure, team, opponent } };
}

export type TeamExample = NonNullable<ReturnType<typeof teamExample>>;

export function teamGames(file: string, team: string, opponent?: string) {
  return "/data/lookup?" + new URLSearchParams({
    league: "NBA", kind: "Game", season: file.slice(0, 4), team, exact: "1", ...(opponent && { opponent }), sort: "newest",
  });
}

export function compareRows({ team, opponent, measure }: TeamExample["pair"], rows: Row[]) {
  const { column, digits, name } = measure;
  const a = rows.find(row => row.team === team.code)?.[column];
  const b = rows.find(row => row.team === opponent.code)?.[column];
  if (rows.length !== 2 || typeof a !== "number" || typeof b !== "number" ||
      !Number.isFinite(a) || !Number.isFinite(b)) {
    return "A comparison needs one reported value for each team.";
  }
  if (a === b) return name + " · " + team.code + " and " + opponent.code + " tied at " + a.toFixed(digits) + ".";
  const [higher, lower] = a > b ? [team, opponent] : [opponent, team];
  const gap = Math.abs(a - b).toFixed(digits);
  const amount = Number(gap) === 0 ? "less than " + 10 ** -digits : gap;
  return name + " · " + higher.code + " leads " + lower.code + " by " + amount + ".";
}
