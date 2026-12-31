import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { leagueSample, tally, years, type Line } from "./standings.ts";
import { csv } from "./workspaceQuery.ts";
import { tripPairs } from "./tripPairs.ts";

export type TripSearch = Record<string, string | string[] | undefined>;
export const tripFilters = {
  season: years, side: ["All", "Away", "Home"], min: ["1","2","3","4","5","6","7"],
  pause: ["Ignore", "3", "5", "7"], order: ["Newest", "Longest", "Best margin", "Worst margin"],
  position: ["2", "3", "4", "5", "6", "7", "Last observed"],
};
const day = (g: Line) => Date.parse(g.date) / 86400000;

// Partition the entire observed team schedule before filtering. An intervening
// home game always separates two away games, even in the road-only view.
function segments(schedule: Line[], pause: string) {
  const runs: Line[][] = [];
  for (const g of schedule) {
    const run = runs.at(-1);
    const last = run?.at(-1);
    if (!run || !last || last.side !== g.side ||
      (pause !== "Ignore" && day(g) - day(last) - 1 >= Number(pause))) runs.push([g]);
    else run.push(g);
  }
  return runs.map((games, i) => {
    const first = games[0], end = games.at(-1)!;
    const consecutive = games.filter((g,j) => j > 0 && day(g) - day(games[j-1]) === 1);
    return { games, first, end, side: first.side, span: day(end) - day(first) + 1, consecutive,
      latest: i === runs.length - 1, rivals: new Set(games.map(g => g.opponent)).size, ...tally(games) };
  });
}

export function teamTrips(search: TripSearch | URLSearchParams) {
  const read = (k: string, fallback: string) => {
    const values = search instanceof URLSearchParams ? search.getAll(k) : search[k];
    return Array.isArray(values) ? (values.length > 1 ? null : values[0] ?? fallback) : values ?? fallback;
  };
  const team = sqlTeams.find(t => t.code === read("team", "BOS"));
  const season = read("season", "2025"), cutoff = read("through", "");
  const side = read("side", "Away"), min = read("min", "2"), pause = read("pause", "Ignore"), order = read("order", "Newest");
  const position = read("position", "2");
  if (!position || !tripFilters.position.includes(position)
    || !team || !season || cutoff === null || !side || !tripFilters.side.includes(side)
    || !min || !tripFilters.min.includes(min) || !pause || !tripFilters.pause.includes(pause)
    || !order || !tripFilters.order.includes(order)) return null;
  const sample = leagueSample(season, "All", cutoff);
  if (!sample) return null;
  const { through, first, end, source } = sample;
  const schedule = sample.all.filter(g => g.code === team.code && g.date <= through);
  const runs = segments(schedule, pause);
  const rows = runs.filter(r => (side === "All" || side === r.side) && r.count >= Number(min));
  rows.sort((a,b) => (order === "Longest" ? b.count - a.count :
    order === "Best margin" ? b.margin! - a.margin! :
    order === "Worst margin" ? a.margin! - b.margin! : 0) || b.first.date.localeCompare(a.first.date));
  const multi = rows.filter(r => r.count > 1);
  const filters = { team: team.code, season, through: cutoff, side, min, pause, order, position };
  const paired = tripPairs(rows, position);
  const query = (patch: Record<string, string> = {}) => new URLSearchParams({ ...filters, through, ...patch });
  return {
    team, filters, through, first, end, source, query, rows, available: runs.length,
    paired, starts: tally(paired.pairs.map(p => p.start)), later: tally(paired.pairs.map(p => p.later)),
    total: tally(rows.flatMap(r => r.games)), opening: tally(multi.map(r => r.first)),
    closing: tally(multi.map(r => r.end)), consecutive: tally(rows.flatMap(r => r.consecutive)),
    longest: rows.reduce((n,r) => Math.max(n,r.count), 0),
  };
}

export function tripsCsv(params: URLSearchParams) {
  const report = teamTrips(params);
  if (!report?.rows.length || params.getAll("detail").length > 1) return null;
  const { rows, filters, source, through, query } = report;
  const { position, ...scheduleFilters } = filters;
  const credit = { ...scheduleFilters, through, report: SITE + "/data/trips?" + query(),
    source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license };
  if (params.get("detail") === "pairs") {
    const { pairs } = report.paired;
    return pairs.length ? csv(pairs.map(p => ({
      start: p.start.date, designation: p.start.side, opening_opponent: p.start.opponent,
      opening_scored: p.start.scored, opening_allowed: p.start.allowed,
      later: p.later.date, game_number: p.position, comparison_position: position, later_opponent: p.later.opponent,
      later_scored: p.later.scored, later_allowed: p.later.allowed,
      outcome: p.transition, scoring_change: p.scoring, allowed_change: p.allowed, margin_change: p.swing,
      opening_record: SITE + "/data/lookup?record=" + p.start.ref + "#record",
      later_record: SITE + "/data/lookup?record=" + p.later.ref + "#record", ...credit,
    }))) : null;
  }
  if (params.has("detail")) {
    if (params.get("detail") !== "games") return null;
    return csv(rows.flatMap(r => r.games.map((g,i) => ({
      start: r.first.date, designation: r.side, position: i + 1, date: g.date, opponent: g.opponent,
      scored: g.scored, allowed: g.allowed, margin: g.scored - g.allowed,
      days_off_within_run: i ? day(g) - day(r.games[i-1]) - 1 : null,
      record: SITE + "/data/lookup?record=" + g.ref + "#record", ...credit,
    }))));
  }
  return csv(rows.map(r => ({
    start: r.first.date, end: r.end.date, designation: r.side, latest_observed: r.latest, days: r.span, games: r.count,
    opponents: r.rivals, consecutive_day_games: r.consecutive.length, wins: r.wins, losses: r.losses, ties: r.ties,
    points_for: r.scored, points_against: r.allowed, mean_margin: r.margin, ...credit,
  })));
}
