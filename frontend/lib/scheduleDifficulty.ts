import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import type { RestSearch } from "./restReport.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { leagueSample, minimums, samples, tally, years, type Line } from "./standings.ts";
import { csv } from "./workspaceQuery.ts";

export const difficultyFilters = {
  season: years, team: sqlTeams.map(t => t.code), sample: samples, recent: ["All", "5", "10", "20", "41"],
  weight: ["Per game", "Per opponent"], min: minimums, outside: ["1", "5", "10", "20", "41"],
};
const defaults = { season: "2025", team: "BOS", sample: "All", recent: "All", weight: "Per game", min: "1", outside: "1" };
type Team = typeof sqlTeams[number];

function measure(team: Team, selected: Line[], schedules: Map<string, Line[]>, filters: typeof defaults) {
  const games = filters.recent === "All" ? selected : selected.slice(-Number(filters.recent));
  const opponents = [...new Set(games.map(g => g.opponent))].map(code => {
    // Exclude every meeting with this club, even those outside its selected sample.
    const rest = tally(schedules.get(code)!.filter(g => g.opponent !== team.code));
    const meetings = games.filter(g => g.opponent === code);
    const rate = rest.count >= Number(filters.outside) ? rest.rate : null;
    const weight = rate === null ? 0 : filters.weight === "Per game" ? meetings.length : 1;
    return { code, meetings, rest, rate, weight };
  }).sort((a,b) => (b.rate ?? -1) - (a.rate ?? -1) || a.code.localeCompare(b.code));
  const rated = opponents.filter(o => o.rate !== null);
  const count = rated.reduce((sum, o) => sum + o.meetings.length, 0);
  const totalWeight = rated.reduce((sum, o) => sum + o.weight, 0);
  const average = totalWeight ? rated.reduce((sum,o) => sum + o.rate! * o.weight, 0) / totalWeight : null;
  // Resolve ranks and ties at displayed precision, after averaging full fractions.
  const score = average === null ? null : Number((average * 100).toFixed(2));
  const eligible = count >= Number(filters.min);
  const strong = tally(rated.flatMap(o => o.rate! >= 0.5 ? o.meetings : []));
  return { ...team, games, opponents, rated, count, totalWeight, average, score, eligible, strong };
}

export function scheduleDifficulty(search: RestSearch | URLSearchParams) {
  const read = (key: string, fallback: string) => {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    return Array.isArray(raw) ? raw.length > 1 ? null : raw[0] ?? fallback : raw ?? fallback;
  };
  const filters = { ...defaults };
  for (const key of Object.keys(filters) as (keyof typeof filters)[]) {
    const selected = read(key, defaults[key]);
    if (!selected || !difficultyFilters[key].includes(selected)) return null;
    filters[key] = selected;
  }
  const cutoff = read("through", "");
  if (cutoff === null) return null;
  const window = leagueSample(filters.season, filters.sample, cutoff);
  if (!window) return null;
  const { source, first, end, through } = window;
  const schedules = new Map(sqlTeams.map(t => [t.code, [] as Line[]]));
  for (const game of window.all) if (game.date <= through) schedules.get(game.code)!.push(game);
  const selected = window.games.filter(g => g.date <= through);
  const teams = sqlTeams.map(t => measure(t, selected.filter(g => g.code === t.code), schedules, filters))
    .sort((a,b) => Number(b.eligible) - Number(a.eligible) ||
      (b.score ?? -1) - (a.score ?? -1) || a.code.localeCompare(b.code));
  const rows = teams.map(t => ({
    ...t, rank: t.eligible ? teams.findIndex(other => other.score === t.score) + 1 : null,
  }));
  const ranked = rows.filter(t => t.eligible);
  const mid = Math.floor(ranked.length / 2);
  const median = ranked.length ? (ranked[mid].score! + ranked[ranked.length - mid - 1].score!) / 2 : null;
  const focus = rows.find(t => t.code === filters.team)!;
  const query = (changes: Record<string,string> = {}) => new URLSearchParams({ ...filters, through, ...changes });
  return { filters, cutoff, through, first, end, source, rows, ranked, median, focus, query };
}

export function difficultyCsv(params: URLSearchParams) {
  const r = scheduleDifficulty(params);
  if (!r || params.getAll("detail").length > 1) return null;
  const { source, filters, through, focus, rows, query } = r;
  const common = { season: filters.season, through, sample: filters.sample, recent: filters.recent,
    weighting: filters.weight, minimum_rated_games: filters.min, minimum_outside_games: filters.outside };
  const credit = { source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license };
  const link = (team: string) => SITE + "/data/difficulty?" + query({ team }) + "#results";
  if (params.has("detail")) {
    if (params.get("detail") !== "games" || !focus.games.length) return null;
    return csv(focus.games.map(g => {
      const { rest, rate, weight, meetings } = focus.opponents.find(o => o.code === g.opponent)!;
      return {
        ...common, team: g.code, date: g.date, designation: g.side, opponent: g.opponent,
        scored: g.scored, allowed: g.allowed, outside_games: rest.count, outside_wins: rest.wins,
        outside_losses: rest.losses, outside_ties: rest.ties, opponent_win_fraction: rate,
        game_weight: weight / meetings.length, game: SITE + "/data/lookup?record=" + g.ref + "#record",
        report: link(g.code), ...credit,
      };
    }));
  }
  return csv(rows.map(t => ({
    ...common, team: t.name, code: t.code, rank: t.rank, games: t.games.length, rated_games: t.count,
    rated_opponents: t.rated.length, total_weight: t.totalWeight, mean_opponent_win_fraction: t.average,
    difficulty_pct: t.score, games_vs_500_or_better: t.strong.count, wins_vs_500_or_better: t.strong.wins,
    losses_vs_500_or_better: t.strong.losses, ties_vs_500_or_better: t.strong.ties,
    report: link(t.code), ...credit,
  })));
}
