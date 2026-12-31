import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { leagueSample, tally, type Line } from "./standings.ts";
import { csv } from "./workspaceQuery.ts";
import { shiftMargins } from "./marginShift.ts";

export const marginSides = ["All", "Home", "Away"];
export const marginOrders = ["Closest", "Widest", "Newest"];
export const marginBands = ["Close", "Middle", "Wide"];
export const marginShifts = ["-10", "-5", "-4", "-3", "-2", "-1", "1", "2", "3", "4", "5", "10"];
export type MarginSearch = Record<string, string | string[] | undefined>;

const margin = (g: Line) => Math.abs(g.scored - g.allowed);

function spread(games: Line[]) {
  const values = games.map(margin).sort((a,b) => a - b);
  const mid = Math.floor(values.length / 2);
  return {
    median: !values.length ? null : values.length % 2 ? values[mid] : (values[mid-1] + values[mid]) / 2,
    p90: values[Math.ceil(values.length * 9 / 10) - 1] ?? null,
  };
}

export function gameMargins(search: MarginSearch | URLSearchParams) {
  const read = (key: string, fallback: string) => {
    const v = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    if (Array.isArray(v)) return v.length > 1 ? null : v[0] ?? fallback;
    return v ?? fallback;
  };
  const team = read("team", "BOS"), focus = sqlTeams.find(t => t.code === team);
  const season = read("season", "2025"), side = read("side", "All"), cutoff = read("through", "");
  const close = read("close", "5"), wide = read("wide", "15"), band = read("band", "Close"), order = read("order", "Closest");
  const shift = read("shift", "3");
  if (!shift || !marginShifts.includes(shift) || !season || !focus || !side || !marginSides.includes(side) || cutoff === null ||
      !close || !/^[1-9]\d?$/.test(close) || Number(close) > 20 ||
      !wide || !/^[1-9]\d?$/.test(wide) || Number(wide) > 50 || Number(wide) <= Number(close) + 1 ||
      !band || !marginBands.includes(band) || !order || !marginOrders.includes(order)) return null;
  const schedule = leagueSample(season, side, cutoff);
  if (!schedule) return null;
  const { source, first, end, through } = schedule;
  const sample = schedule.games.filter(g => g.date <= through);
  const games = sample.filter(g => g.code === focus.code);
  // The absolute margin is identical from both perspectives. Count each
  // fixture once for the league baseline, including games involving this club.
  const league = side === "All" ? sample.filter(g => g.side === "Home") : sample;
  const filters = { season, team: focus.code, through, side, close, wide, band, order, shift };
  const query = (patch: Record<string,string> = {}) => new URLSearchParams({ ...filters, ...patch });
  const low = Number(close), high = Number(wide);
  function group<T extends number | null>(min: number, max: T) {
    const includes = (g: Line) => margin(g) >= min && (max === null || margin(g) <= max);
    const rows = games.filter(includes);
    const count = league.filter(includes).length;
    const share = games.length ? rows.length / games.length : null;
    const benchmark = league.length ? count / league.length : null;
    return { min, max, rows, ...tally(rows), share, leagueCount: count, benchmark,
      gap: share === null || benchmark === null ? null : (share - benchmark) * 100 };
  }
  const intervals = [group(0, low), group(low+1, high-1), group(high, null)];
  const bands = intervals.map((g,i) => ({ ...g, name: marginBands[i], label: g.max === null ? g.min + "+" :
    g.min === g.max ? String(g.min) : g.min + "–" + g.max }));
  const selected = bands.find(b => b.name === band)!;
  const evidence = [...selected.rows].sort((a,b) => {
    const diff = order === "Newest" ? 0 : order === "Closest" ? margin(a) - margin(b) : margin(b) - margin(a);
    return diff || b.date.localeCompare(a.date) || a.ref.localeCompare(b.ref);
  });
  const sensitivity = [...new Set([1, 2, 3, 5, 10, 15, 20, low])].sort((a,b) => a-b).map(n => group(0, n));
  return {
    filters, source, first, end, query, focus, selected, evidence, bands, sensitivity,
    scenario: shiftMargins(evidence, Number(shift), selected.min, selected.max),
    teamSpread: spread(games), leagueSpread: spread(league), teamCount: games.length, leagueCount: league.length,
    outside: tally(games.filter(g => margin(g) > low)),
  };
}

export function marginsCsv(params: URLSearchParams) {
  const report = gameMargins(params);
  if (!report?.teamCount || params.getAll("detail").length > 1) return null;
  const { filters, bands, query, source, teamCount, leagueCount, evidence, sensitivity, teamSpread, leagueSpread } = report;
  const credit = { source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license };
  if (params.get("detail") === "scenario") {
    if (!evidence.length) return null;
    return csv(report.scenario.rows.map(r => ({
      ...filters, shift: Number(filters.shift), date: r.game.date, opponent: r.game.opponent, designation: r.game.side,
      actual_scored: r.game.scored, actual_allowed: r.game.allowed, actual_margin: r.before, actual_outcome: r.actual,
      hypothetical_margin: r.after, hypothetical_outcome: r.adjusted, changed_result: r.changed, outside_original_band: r.leaves,
      record: SITE + "/data/lookup?record=" + r.game.ref + "#record", report: SITE + "/data/margins?" + query(), ...credit,
    })));
  }
  if (params.has("detail")) {
    if (params.get("detail") !== "games" || !evidence.length) return null;
    return csv(evidence.map(g => ({
      season: filters.season, team: filters.team, through: filters.through, side: filters.side,
      close: filters.close, wide: filters.wide, band: filters.band, order: filters.order,
      date: g.date, opponent: g.opponent, designation: g.side, scored: g.scored, allowed: g.allowed,
      margin: g.scored - g.allowed, absolute_margin: margin(g), record: SITE + "/data/lookup?record=" + g.ref + "#record",
      report: SITE + "/data/margins?" + query(), ...credit,
    })));
  }
  return csv([
    ...bands.map(b => ({ ...b, scope: "Band" })),
    ...sensitivity.map(b => ({ ...b, name: "Within " + b.max, scope: "Cumulative" })),
  ].map(b => ({
    season: filters.season, team: filters.team, through: filters.through, side: filters.side, scope: b.scope,
    label: b.name, min_points: b.min, max_points: b.max, games: b.count, team_sample: teamCount, fraction: b.share,
    wins: b.wins, losses: b.losses, ties: b.ties, win_fraction: b.rate, mean_signed_margin: b.margin,
    league_games: b.leagueCount, league_sample: leagueCount, league_fraction: b.benchmark, gap_percentage_points: b.gap,
    team_median_absolute: teamSpread.median, team_p90_absolute: teamSpread.p90,
    league_median_absolute: leagueSpread.median, league_p90_absolute: leagueSpread.p90,
    report: SITE + "/data/margins?" + query(), ...credit,
  })));
}
