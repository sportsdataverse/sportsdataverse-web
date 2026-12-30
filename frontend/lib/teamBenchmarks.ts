import snapshot from "../content/teamBenchmarks.json" with { type: "json" };
import { assets } from "./publicSql.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { license } from "./publicData.ts";
import { csv } from "./workspaceQuery.ts";
import { SITE } from "./metadata.ts";

export const metrics = [
  ["avgPoints", "Points per game"],
  ["avgRebounds", "Rebounds per game"],
  ["totalRebounds", "Total rebounds"],
  ["assistTurnoverRatio", "Assists per turnover"],
  ["avgAssists", "Assists per game"],
  ["avgTurnovers", "Turnovers per game"],
  ["fieldGoalPct", "Field goals (%)"],
  ["threePointPct", "Three-pointers (%)"],
] as const;
export const seasons = ["2026", "2025", "2024"];
export const samples = ["82", "41", "1"];
export type Choices = Record<string, string | string[] | undefined>;

export function benchmarks({ season = "2025", metric = "avgPoints", min = "82", team = "BOS" }: Choices) {
  const choice = metrics.find(([key]) => key === metric);
  const focus = sqlTeams.find(t => t.code === team);
  if (!choice || !focus || typeof min !== "string" || !samples.includes(min)
    || typeof season !== "string" || !seasons.includes(season)) return null;
  const [key, label] = choice;
  const digits = key === "totalRebounds" ? 0 : key === "assistTurnoverRatio" ? 3 : 2;
  const ascending = key === "avgTurnovers";
  const year = Number(season);
  const all = snapshot.filter(r => r.year === year);
  const ordered = all.filter(r => r.gamesPlayed >= Number(min))
    .sort((a,b) => (ascending ? 1 : -1) * (a[key] - b[key]) || a.code.localeCompare(b.code));
  const middle = Math.floor(ordered.length / 2);
  const median = (ordered[middle][key] + ordered[Math.floor((ordered.length - 1) / 2)][key]) / 2;
  const rows = ordered.map(r => ({
    rank: ordered.findIndex(other => other[key] === r[key]) + 1,
    code: r.code, games: r.gamesPlayed, value: r[key], gap: r[key] - median,
  }));
  const selected = rows.find(r => r.code === focus.code);
  const history = snapshot.filter(r => r.code === focus.code).map(r =>
    ({ year: r.year, games: r.gamesPlayed, value: r[key] }));
  const file = season + ".csv";
  const source = assets.find(a => a.file === file)!;
  const link = (changes: Partial<{ team: string; season: string; min: string; metric: string }> = {}) =>
    "/data/benchmarks?" + new URLSearchParams({ season, metric: key, min, team: focus.code, ...changes });
  return { rows, focus, selected, history, label, key, year, min, median, digits, ascending, source, link };
}

export function benchmarkDownload(search: URLSearchParams) {
  const filters: Choices = {};
  for (const key of ["season", "team", "min", "metric"]) {
    if (search.getAll(key).length > 1) return null;
    filters[key] = search.get(key) ?? undefined;
  }
  const report = benchmarks(filters);
  if (!report) return null;
  const { source, year, key, rows, min, median, link } = report;
  const data = csv(rows.map(r => ({
    year, minimum_games: Number(min), metric: key, rank: r.rank, team: r.code, games: r.games,
    value: r.value, median, difference: r.gap, report: SITE + link(),
    source: source.url, sha256: source.digest, attribution: "ESPN via SportsDataverse", license,
  })));
  return { data, name: "nba-" + year + "-" + key + "-" + min + "gp.csv" };
}
