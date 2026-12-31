import { SITE } from "./metadata.ts";
import { restPairs } from "./restPairs.ts";
import { datasets, license } from "./publicData.ts";
import { records, hasScore } from "./publicLookup.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { csv } from "./workspaceQuery.ts";

export const clubs = sqlTeams.map(t => t.name);
const schedules = datasets.find(d => d.slug === "nba-schedule")!.releases;
export const restFilters = {
  season: schedules.map(r => String(r.year)),
  team: clubs,
  opponent: clubs,
  side: ["Home", "Away"],
  rest: ["Back-to-back", "One day", "Two or more", "Unknown"],
  load: ["Three in four", "Four in six"],
  edge: ["More rest", "Same rest", "Less rest", "Unknown"],
};
export type RestSearch = Record<string, string | string[] | undefined>;

function selection(search: RestSearch | URLSearchParams) {
  const params = new URLSearchParams();
  for (const [key, choices] of Object.entries(restFilters)) {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    const values = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
    if (values.length > 1) return null;
    const value = values[0] ?? (key === "team" ? "Boston Celtics" : key === "season" ? "2025" : "");
    if (!value && key !== "team" && key !== "season") continue;
    if (!choices.includes(value)) return null;
    params.set(key, value);
  }
  return params.get("team") === params.get("opponent") ? null : params;
}

export const clubGames = records.flatMap(r => r.kind === "Game" && r.date && hasScore(r.scores) && r.teams.every(t => clubs.includes(t))
  ? [{ ...r, date: r.date, scores: r.scores }] : []).sort((a, b) => a.date.localeCompare(b.date));

type History = { days: number[]; lastSide: string; run: number };

// Process both clubs in date order before applying any viewer filters. A season
// opener has no prior sample. Only the club schedule contributes to its workload.
function seasonLoad(team: string, year: number) {
  const history = new Map<string, History>();
  const season = clubGames.filter(g => g.season === year);
  return season.flatMap(game => {
    const date = game.date;
    const day = Date.parse(date + "T00:00:00Z") / 86_400_000;
    const lines = game.teams.map((name, index) => {
      const side = index ? "Home" : "Away";
      const h = history.get(name) ?? { days: [], lastSide: "", run: 0 };
      const prior = h.days.at(-1);
      const daysOff = prior === undefined ? null : day - prior - 1;
      const run = h.lastSide === side ? h.run + 1 : 1;
      const days = [...h.days.filter(d => day - d < 7), day];
      history.set(name, { days, lastSide: side, run });
      const count = (span: number) => days.filter(d => day - d < span).length;
      return { side, daysOff, run, inFour: count(4), inSix: count(6), inSeven: days.length };
    });
    const i = game.teams.indexOf(team);
    if (i < 0) return [];
    const line = lines[i], other = lines[1 - i];
    const diff = line.daysOff === null || other.daysOff === null ? null : line.daysOff - other.daysOff;
    const margin = game.scores[i] - game.scores[1 - i];
    return [{
      ...line, date, team, opponent: game.teams[1 - i], ref: game.ref,
      rest: line.daysOff === null ? "Unknown" : line.daysOff === 0 ? "Back-to-back"
        : line.daysOff === 1 ? "One day" : "Two or more",
      opponentDaysOff: other.daysOff, diff,
      edge: diff === null ? "Unknown" : diff > 0 ? "More rest" : diff < 0 ? "Less rest" : "Same rest",
      points: game.scores[i], allowed: game.scores[1 - i], margin,
    }];
  });
}

type Line = ReturnType<typeof seasonLoad>[number];

export function restTotals(rows: Line[]) {
  const wins = rows.filter(g => g.margin > 0).length;
  const losses = rows.filter(g => g.margin < 0).length;
  return {
    games: rows.length, wins, losses, ties: rows.length - wins - losses,
    mean: rows.length ? rows.reduce((total, g) => total + g.margin, 0) / rows.length : null,
  };
}

export function restReport(search: RestSearch | URLSearchParams) {
  const params = selection(search);
  if (!params) return null;
  const team = params.get("team")!;
  const source = schedules.find(s => String(s.year) === params.get("season"))!;
  const all = seasonLoad(team, source.year);
  const rows = all.filter(g => {
    if (params.get("load") === "Three in four" && g.inFour < 3) return false;
    if (params.get("load") === "Four in six" && g.inSix < 4) return false;
    return (["opponent", "side", "rest", "edge"] as const)
      .every(key => !params.has(key) || g[key] === params.get(key));
  });
  const peak = rows.reduce<Line | undefined>((best, g) => !best || g.inSeven > best.inSeven ? g : best, undefined);
  return { team, source, params, rows, peak, total: all.length, comparison: restPairs(all, rows) };
}

export function restCsv(search: URLSearchParams) {
  const report = restReport(search);
  if (!report?.rows.length) return null;
  const { rows, source } = report;
  if (search.has("detail")) {
    const { pairs } = report.comparison;
    if (search.getAll("detail").length !== 1 || search.get("detail") !== "pairs" || !pairs.length) return null;
    return csv(pairs.map(p=>({
      season:source.year, team:report.team, previous_date:p.before.date, previous_opponent:p.before.opponent,
      date:p.game.date, opponent:p.game.opponent, days_off:p.game.daysOff, designation_change:p.transition,
      previous_margin:p.before.margin, margin:p.game.margin, change:p.change, scoring_change:p.scoring,
      reduction_in_points_allowed:p.defending, results:p.outcome,
      previous_game:SITE+"/data/lookup?record="+p.before.ref+"#record",
      game:SITE+"/data/lookup?record="+p.game.ref+"#record", report:SITE+"/data/rest?"+report.params+"#pairs",
      source:source.url, sha256:source.sha256, attribution:"ESPN via SportsDataverse", license,
    })));
  }
  return csv(rows.map(g => ({
    season: source.year, date: g.date, team: g.team, opponent: g.opponent, designation: g.side,
    days_off: g.daysOff, opponent_days_off: g.opponentDaysOff, rest_difference: g.diff,
    games_in_four_days: g.inFour, games_in_six_days: g.inSix, games_in_seven_days: g.inSeven,
    consecutive_at_designation: g.run, points_for: g.points, points_against: g.allowed, margin: g.margin,
    record: SITE + "/data/lookup?record=" + g.ref + "#record", source: source.url,
    attribution: "ESPN via SportsDataverse", license,
  })));
}
