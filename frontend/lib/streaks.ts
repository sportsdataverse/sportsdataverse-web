import { SITE } from "./metadata.ts";
import { streakSteps } from "./streakSteps.ts";
import { datasets, license } from "./publicData.ts";
import { clubGames, clubs, restFilters, type RestSearch } from "./restReport.ts";
import { csv } from "./workspaceQuery.ts";

const schedules = datasets.find(d => d.slug === "nba-schedule")!.releases;
export const streakFilters = {
  season: restFilters.season, team: ["All", ...clubs], outcome: ["Wins", "Losses", "Both"],
  min: ["1", "2", "3", "5", "7", "10", "15", "20"], opponent: ["All", ...clubs],
  status: ["All", "Broken", "Through last game"], sort: ["Longest", "Most recent", "Closest average"],
};
const defaults = { season: "2025", team: "All", outcome: "Wins", min: "3", opponent: "All", status: "All", sort: "Longest" };
export const pageSize = 10;

type Game = {
  ref: string; date: string; side: string; opponent: string;
  points: number; allowed: number; margin: number;
};

// Never filter out losses or remove opponents before constructing runs.
// A tie ends the prior run without starting a win or loss streak.
export function runs(games: Game[]) {
  const spans: { outcome: string; games: Game[]; breaker?: Game }[] = [];
  for (const game of games) {
    const outcome = game.margin > 0 ? "Wins" : game.margin < 0 ? "Losses" : null;
    const active = spans.at(-1);
    if (active && !active.breaker) {
      if (active.outcome === outcome) {
        active.games.push(game);
        continue;
      }
      active.breaker = game;
    }
    if (outcome) spans.push({ outcome, games: [game] });
  }
  return spans;
}

function seasonRuns(year: number) {
  const byClub = new Map(clubs.map(name => [name, [] as Game[]]));
  for (const game of clubGames) {
    if (game.season !== year) continue;
    game.teams.forEach((team, i) => {
      const points = game.scores[i], allowed = game.scores[1-i];
      byClub.get(team)!.push({ ref: game.ref, date: game.date, opponent: game.teams[1-i],
        side: i ? "Home" : "Away", points, allowed, margin: points - allowed });
    });
  }
  return clubs.flatMap(team => runs(byClub.get(team)!).map(span => {
    const { games } = span;
    const first = games[0].date, last = games.at(-1)!.date;
    const net = games.reduce((n,g) => n + g.margin, 0);
    return {
      ...span, team, first, last, length: games.length, net, mean: net / games.length,
      id: team + " " + first, days: 1 + (Date.parse(last) - Date.parse(first)) / 86_400_000,
      home: games.filter(g => g.side === "Home").length, close: games.filter(g => Math.abs(g.margin) <= 5).length,
      status: span.breaker ? "Broken" : "Through last game",
    };
  }));
}

export function streakReport(search: RestSearch | URLSearchParams) {
  const read = (key: string, fallback: string) => {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    return Array.isArray(raw) ? (raw.length > 1 ? null : raw[0] ?? fallback) : raw ?? fallback;
  };
  const filters = { ...defaults };
  for (const key of Object.keys(filters) as (keyof typeof filters)[]) {
    const choice = read(key, defaults[key]);
    if (!choice || !streakFilters[key].includes(choice)) return null;
    filters[key] = choice;
  }
  const { team, opponent, season, outcome, min, status, sort } = filters;
  if (team !== "All" && team === opponent) return null;
  const source = schedules.find(s => String(s.year) === season)!;
  const rows = seasonRuns(source.year).filter(r =>
    (team === "All" || team === r.team) && (outcome === "Both" || outcome === r.outcome) &&
    r.length >= Number(min) && (status === "All" || status === r.status) &&
    (opponent === "All" || r.games.some(g => g.opponent === opponent)));
  rows.sort((a,b) => {
    const primary = sort === "Longest" ? b.length - a.length
      : sort === "Closest average" ? Math.abs(a.mean) - Math.abs(b.mean) : 0;
    return primary || b.last.localeCompare(a.last) || a.team.localeCompare(b.team);
  });

  const pick = read("pick", "");
  const number = read("page", "1");
  if (pick === null || !number || !/^[1-9]\d{0,3}$/.test(number)) return null;
  if (pick && (search instanceof URLSearchParams ? search.has("page") : search.page !== undefined)) return null;
  const index = pick ? rows.findIndex(r => r.id === pick) : (Number(number) - 1) * pageSize;
  if (index < 0 || (index > 0 && index >= rows.length)) return null;
  const page = Math.floor(index / pageSize) + 1;
  const visible = rows.slice((page-1)*pageSize, page*pageSize);
  const selected = rows[index];
  const query = (extra: Record<string,string> = {}) => new URLSearchParams({ ...filters, ...extra });
  return { source, filters, rows, visible, selected, page, pages: Math.ceil(rows.length / pageSize), query,
    milestones: streakSteps(rows, Number(min)) };
}

export function streakCsv(search: URLSearchParams) {
  const report = streakReport(search);
  if (!report?.rows.length) return null;
  const { source, query, rows, selected } = report;
  const provenance = {
    source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license,
  };
  if (search.getAll("detail").length > 1) return null;
  if (search.has("detail")) {
    if (search.get("detail") === "milestones") {
      const link = (id:string|null) => id ? SITE+"/data/streaks?"+query({pick:id})+"#run" : null;
      return csv(report.milestones.map(({example,ending,...step})=>({
        ...report.filters, ...step, continued_example:link(example), broken_example:link(ending),
        report:SITE+"/data/streaks?"+query()+"#milestones", ...provenance,
      })));
    }
    if (search.get("detail") !== "games" || !search.get("pick")) return null;
    return csv(selected.games.map((g,i) => ({
      season: source.year, team: selected.team, outcome: selected.outcome, game_number: i + 1, date: g.date,
      designation: g.side, opponent: g.opponent, points_for: g.points, points_against: g.allowed, margin: g.margin,
      record: SITE + "/data/lookup?record=" + g.ref + "#record", ...provenance,
    })));
  }
  return csv(rows.map(r => ({
    season: source.year, team: r.team, outcome: r.outcome, games: r.length, first: r.first, last: r.last,
    days_inclusive: r.days, home: r.home, away: r.length - r.home, within_five: r.close,
    net_points: r.net, mean_margin: r.mean, status: r.status, next_game: r.breaker?.date,
    report: SITE + "/data/streaks?" + query({ pick: r.id }) + "#run", ...provenance,
  })));
}
