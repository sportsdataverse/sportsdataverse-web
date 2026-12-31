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

/** Hold the reported value fixed. Only the eligible comparison group changes. */
export function benchmarkStability(report: NonNullable<ReturnType<typeof benchmarks>>) {
  const { year, focus, key, source } = report;
  const games = report.history.find(h => h.year === year)!.games;
  return samples.map(min => {
    const { rows, selected, median, link } = benchmarks({
      season: String(year), team: focus.code, metric: key, min,
    })!;
    const ahead = selected ? selected.rank - 1 : null;
    const tied = selected ? rows.filter(r => r.value === selected.value).length - 1 : null;
    const behind = ahead !== null && tied !== null ? rows.length - 1 - ahead - tied : null;
    const fraction = behind !== null && rows.length > 1 ? behind / (rows.length - 1) : null;
    return {
      season: year, team: focus.code, metric: key, games, minimum_games: Number(min),
      teams: rows.length, games_short: Math.max(0, Number(min) - games),
      rank: selected?.rank ?? null, ahead, tied, behind, fraction_beaten: fraction,
      median, gap: selected?.gap ?? null, reference_minimum: Number(report.min),
      places_gained: selected && report.selected ? report.selected.rank - selected.rank : null,
      report: SITE + link(), source: source.url, sha256: source.digest, attribution: "ESPN via SportsDataverse", license,
    };
  });
}

export function benchmarkDownload(search: URLSearchParams) {
  const filters: Choices = {};
  for (const key of ["season", "team", "min", "metric"]) {
    if (search.getAll(key).length > 1) return null;
    filters[key] = search.get(key) ?? undefined;
  }
  const report = benchmarks(filters);
  if (!report) return null;
  if (search.has("detail")) {
    if (search.getAll("detail").length !== 1 || search.get("detail") !== "stability") return null;
    return { data: csv(benchmarkStability(report)), name: "nba-" + report.year + "-" + report.focus.code + "-stability.csv" };
  }
  const { source, year, key, rows, min, median, link } = report;
  const data = csv(rows.map(r => ({
    year, minimum_games: Number(min), metric: key, rank: r.rank, team: r.code, games: r.games,
    value: r.value, median, difference: r.gap, report: SITE + link(),
    source: source.url, sha256: source.digest, attribution: "ESPN via SportsDataverse", license,
  })));
  return { data, name: "nba-" + year + "-" + key + "-" + min + "gp.csv" };
}
