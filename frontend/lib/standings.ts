import { SITE } from "./metadata.ts";
import { standingsLine } from "./standingsLine.ts";
export const goals = ["1","3","5","10","15"];
import { datasets, license } from "./publicData.ts";
import { hasScore, records } from "./publicLookup.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { csv } from "./workspaceQuery.ts";

const codes = new Map(sqlTeams.map(t => [t.name, t.code]));
const schedules = datasets.find(d => d.slug === "nba-schedule")!.releases;
export const years = schedules.map(r => String(r.year));
export const samples = ["All", "Home", "Away", "Within 5"];
export const minimums = ["1", "5", "10", "20", "41", "82"];
type Search = Record<string, string | string[] | undefined>;

// Each completed game between two NBA clubs has two perspectives. Dates are
// published calendar days, independent of the browser and server time zones.
const lines = records.flatMap(g => {
  if (g.kind !== "Game" || !g.date || !hasScore(g.scores) || !g.teams.every(t => codes.has(t))) return [];
  const { date, scores, teams, ref, season } = g;
  return teams.map((name, i) => ({
    date, ref, season, code: codes.get(name)!, side: i ? "Home" : "Away",
    opponent: codes.get(teams[1-i])!, scored: scores[i], allowed: scores[1-i],
  }));
}).sort((a, b) => a.date.localeCompare(b.date));
export type Line = typeof lines[number];

export function tally(games: Line[]) {
  let wins = 0, losses = 0, scored = 0, allowed = 0;
  for (const g of games) {
    if (g.scored > g.allowed) wins++;
    if (g.scored < g.allowed) losses++;
    scored += g.scored;
    allowed += g.allowed;
  }
  const count = games.length, ties = count - wins - losses;
  return {
    count, wins, losses, ties, scored, allowed, last: games.at(-1),
    rate: count ? (wins + ties / 2) / count : null,
    margin: count ? (scored - allowed) / count : null,
  };
}

export function ranking(games: Line[], through: string, min: number) {
  const grouped = new Map(sqlTeams.map(team => [team.code, [] as Line[]]));
  for (const g of games) {
    if (g.date > through) break;
    grouped.get(g.code)!.push(g);
  }
  const teams = sqlTeams.map(t => ({ ...t, ...tally(grouped.get(t.code)!) }));
  const eligible = teams.filter(t => t.count >= min).sort((a, b) =>
    b.rate! - a.rate! || a.code.localeCompare(b.code));
  return {
    teams,
    rows: eligible.map(t => ({ ...t, rank: eligible.findIndex(other => other.rate === t.rate) + 1 })),
  };
}

export function leagueSample(season: string, sample: string, cutoff: string) {
  const source = schedules.find(r => String(r.year) === season);
  if (!source || !samples.includes(sample)) return null;

  const all = lines.filter(g => g.season === source.year);
  const dates = [...new Set(all.map(g => g.date))];
  const first = dates[0], end = dates.at(-1);
  if (!end) return null;
  const through = cutoff === "" ? end : cutoff;
  if (!through || !/^\d{4}-\d\d-\d\d$/.test(through) || through < first || through > end
    || !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10) !== through) return null;
  const games = all.filter(g => sample === "All" || g.side === sample ||
    (sample === "Within 5" && Math.abs(g.scored - g.allowed) <= 5));
  return { source, first, end, through, dates, games, all };
}

export function standings(search: Search | URLSearchParams) {
  function value(key: string, fallback: string) {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    if (Array.isArray(raw)) return raw.length > 1 ? null : raw[0] ?? fallback;
    return raw ?? fallback;
  }
  const season = value("season", "2025"), sample = value("sample", "All");
  const min = value("min", "1"), team = value("team", "BOS");
  const cutoff = value("through", "");
  const goal = value("goal","5");
  if (!goal || !goals.includes(goal)) return null;
  if (!season || !sample || cutoff === null || !team || !sqlTeams.some(t => t.code === team)
    || !min || !minimums.includes(min)) return null;
  const window = leagueSample(season, sample, cutoff);
  if (!window) return null;
  const { source, first, end, through, dates, games } = window;
  const prior = new Date(Date.parse(through) - 7 * 86_400_000).toISOString().slice(0,10);
  const current = ranking(games, through, Number(min));
  const previous = ranking(games, prior, Number(min));
  const rows = current.rows.map(row => {
    const before = previous.rows.find(t => t.code === row.code);
    return { ...row, priorRank: before?.rank, change: before ? before.rank - row.rank : null };
  });
  const focus = current.teams.find(t => t.code === team)!;
  const selected = rows.find(r => r.code === team);
  const week = games.filter(g => g.code === team && g.date > prior && g.date <= through);
  const params = { season: String(source.year), sample, min, team, through, ...(goal !== "5" && {goal}) };
  function query(patch: Partial<Record<"team" | "through" | "min", string>> = {}) {
    return new URLSearchParams({ ...params, ...patch });
  }
  return {
    source, first, end, through, prior, sample, min, query, rows, focus, week, selected,
    goal, line: standingsLine(rows,Number(goal)),
    recent: tally(week), previous: dates.filter(d => d < through).at(-1), next: dates.find(d => d > through),
  };
}

export function standingsCsv(params: URLSearchParams) {
  const report = standings(params);
  if (!report?.rows.length) return null;
  const { source, rows, sample, min, through, prior, query } = report;
  if (params.has("detail")) {
    const { line } = report;
    if (params.getAll("detail").length !== 1 || params.get("detail") !== "line" || !line) return null;
    return csv(line.entries.map(entry => ({
      season:source.year, through, sample, minimum_games:Number(min), target_position:line.position,
      target_rate:line.rate, ...entry, basis:"One team changes at a time. Other records and the line stay fixed.",
      report:SITE + "/data/standings?" + query({team:entry.code}) + "#line",
      source:source.url, sha256:source.sha256, attribution:"ESPN via SportsDataverse", license,
    })));
  }
  return csv(rows.map(r => ({
    season: source.year, through, sample, minimum_games: Number(min),
    rank: r.rank, team: r.name, code: r.code, games: r.count, wins: r.wins, losses: r.losses, ties: r.ties,
    win_fraction: r.rate, points_for: r.scored, points_against: r.allowed, mean_margin: r.margin,
    prior_date: prior, prior_rank: r.priorRank ?? null, rank_change: r.change, last_game: r.last?.date,
    report: SITE + "/data/standings?" + query({ team: r.code }), source: source.url, sha256: source.sha256,
    scope: "Archived NBA club games including playoffs. Ties count half a win.",
    attribution: "ESPN via SportsDataverse", license,
  })));
}
