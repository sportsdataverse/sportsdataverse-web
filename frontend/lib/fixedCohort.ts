import snapshot from "../content/teamBenchmarks.json" with { type: "json" };
import { benchmarks, type Choices } from "./teamBenchmarks.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { csv } from "./csvRows.ts";
import { license } from "./publicData.ts";

export const periods = {
  "2024–2026": ["2024", "2025", "2026"],
  "2024–2025": ["2024", "2025"],
  "2025–2026": ["2025", "2026"],
};
export const cohortPath = "/data/benchmarks/cohort";

export function baseline(values: number[]) {
  if (!values.length) return null;
  const mean = values.reduce((s, n) => s + n, 0) / values.length;
  const spread = values.every(n => n === values[0]) ? 0 :
    Math.sqrt(values.reduce((s, n) => s + (n - mean) ** 2, 0) / values.length);
  return { mean, spread };
}

export function fixedCohort(filters: Choices) {
  const { period = "2024–2026", reference = "2025", metric, min, team = "MIA" } = filters;
  if (typeof period !== "string" || !Object.hasOwn(periods, period)) return null;
  const years = periods[period as keyof typeof periods];
  if (typeof reference !== "string" || !years.includes(reference)) return null;

  // All seasons come from the same reviewed schema. No per-season overrides.
  const reports = years.map(season => benchmarks({ season, metric, min, team }));
  const first = reports[0];
  if (!first || !reports.every((r): r is NonNullable<typeof r> => !!r && r.key === first.key)) return null;
  const common = first.rows.filter(r => reports.every(s => s.rows.some(t => t.code === r.code)));
  const keep = new Set(common.map(t => t.code));
  const excluded = sqlTeams.filter(t => !keep.has(t.code)).map(t => ({
    ...t, short: reports.flatMap(s => {
      if (s.rows.some(r => r.code === t.code)) return [];
      const details = snapshot.find(r => r.year === s.year && r.code === t.code);
      return [{ year: s.year, games: details?.gamesPlayed }];
    }),
  }));
  const ref = reports[years.indexOf(reference)];
  const stats = baseline(ref.rows.filter(t => keep.has(t.code)).map(t => t.value));
  if (!stats) return null;
  const { mean, spread } = stats;
  const series = reports.map(report => {
    const { rows: league, year, source } = report;
    const peers = league.filter(t => keep.has(t.code));
    const median = (peers[Math.floor(peers.length / 2)].value + peers[Math.floor((peers.length - 1) / 2)].value) / 2;
    const rows = peers.map(t => ({
      code: t.code, games: t.games, value: t.value, leagueRank: t.rank,
      rank: peers.findIndex(p => p.value === t.value) + 1,
      score: spread > 0 ? (t.value - mean) / spread : null,
    }));
    return { year, source, league, rows, median };
  });
  const { focus, key, digits, label, ascending } = first;
  const link = (changes: { period?: string; team?: string; metric?: string; reference?: string; min?: string } = {}) =>
    cohortPath + "?" + new URLSearchParams({ period, reference, metric: key, team: focus.code, min: first.min, ...changes });
  return { series, mean, spread, excluded, reference, period, focus, key, label, ascending, digits, min: first.min, link };
}

export function cohortDownload(search: URLSearchParams) {
  const filters: Choices = {};
  for (const key of ["period", "reference", "metric", "team", "min"]) {
    if (search.getAll(key).length > 1) return null;
    filters[key] = search.get(key) ?? undefined;
  }
  const report = fixedCohort(filters);
  if (!report) return null;
  const { series, key, label, period, min, reference, mean, spread, ascending } = report;
  return csv(series.flatMap(({ year, rows, league, source }) => rows.map(r => ({
    year, team: r.code, metric: key, unit: label, games: r.games, value: r.value,
    period, minimum_games_each_year: Number(min), reference_season: Number(reference),
    reference_mean: mean, reference_population_sd: spread, z_score: r.score,
    order: ascending ? "lowest first" : "highest first",
    common_rank: r.rank, common_teams: rows.length, league_rank: r.leagueRank, league_teams: league.length,
    source: source.url, sha256: source.digest, attribution: "ESPN via SportsDataverse", license,
  }))));
}
