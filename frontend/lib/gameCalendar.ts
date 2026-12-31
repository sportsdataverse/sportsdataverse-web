import { dailyScores, exampleDay, gameFilters, slates } from "./dailyScores.ts";
import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { teamMonth } from "./calendarLedger.ts";
import { csv } from "./workspaceQuery.ts";

export type CalendarSearch = Record<string, string | string[] | undefined>;
export const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const measures = ["Games", "Within 5", "Home wins", "Away wins"];
// Only offer months within a release. Off-season days have no coverage.
export const months = slates.flatMap(s => {
  const first = new Date(s.days[0]);
  const last = s.days.at(-1)!.slice(0,7);
  first.setUTCDate(1);
  const list: string[] = [];
  while (first.toISOString().slice(0,7) <= last) {
    list.push(first.toISOString().slice(0,7));
    first.setUTCMonth(first.getUTCMonth()+1);
  }
  return list;
}).sort();

function day(date: string, sample: string, team: string, measure: string) {
  const board = dailyScores({ date, sample });
  if (!board) return null;
  const games = board.rows.filter(g => team === "All" || g.visiting === team || g.hosting === team);
  const home = games.filter(g => g.host > g.road).length;
  const away = games.filter(g => g.road > g.host).length;
  const close = games.filter(g => g.margin <= 5).length;
  const points = games.reduce((sum,g) => sum + g.total, 0);
  const value = measure === "Home wins" ? home : measure === "Away wins" ? away :
    measure === "Within 5" ? close : games.length;
  return {
    date, weekday: new Date(date).getUTCDay(), count: board.count, games, home, away, close, points,
    value, ties: games.length - home - away, scoreboard: "/data/scoreboard?" + board.query() + "#results",
  };
}

export function gameCalendar(search: CalendarSearch | URLSearchParams) {
  const read = (key: string, fallback: string) => {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    return Array.isArray(raw) ? raw.length > 1 ? null : raw[0] ?? fallback : raw ?? fallback;
  };
  const month = read("month", exampleDay.slice(0,7)), team = read("team", "All");
  const sample = read("sample", gameFilters[0]), measure = read("measure", measures[0]);
  if (!month || !months.includes(month) || !team || (team !== "All" && !sqlTeams.some(t => t.code === team)) ||
    !sample || !gameFilters.includes(sample) || !measure || !measures.includes(measure)) return null;
  const index = months.indexOf(month);
  const slate = slates.find(s => s.days[0].slice(0,7) <= month && s.days.at(-1)!.slice(0,7) >= month)!;
  const start = new Date(month + "-01");
  const length = new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
  const cells = Array.from({length}, (_,i) => day(month + "-" + String(i+1).padStart(2,"0"),sample,team,measure));
  const days = cells.filter(d => d !== null);
  const active = days.filter(d => d.games.length);
  const games = active.flatMap(d => d.games);
  const peak = Math.max(0,...days.map(d => d.value));
  const periods = weekdays.map((label,i) => {
    const dates = days.filter(d => d.weekday === i);
    return { label, dates: dates.length, games: dates.reduce((n,d) => n + d.games.length,0),
      value: dates.reduce((n,d) => n + d.value,0) };
  });
  const filters = { month, team, sample, measure };
  const query = (patch: Partial<typeof filters> = {}) => new URLSearchParams({ ...filters, ...patch });
  return {
    ledger: team !== "All" && games.length ? teamMonth(team, games) : null,
    filters, query, offset: start.getUTCDay(), cells, days, active, peak, periods, games,
    leaders: peak ? days.filter(d => d.value === peak) : [],
    points: days.reduce((n,d) => n + d.points,0), source: slate.source,
    previous: months[index-1], next: months[index+1],
  };
}

export function calendarCsv(params: URLSearchParams) {
  const report = gameCalendar(params);
  if (!report || params.getAll("detail").length > 1) return null;
  const { days, games, source, query, filters } = report;
  const credit = { ...filters, report: SITE + "/data/calendar?" + query(), season: source.year,
    source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license };
  if (params.has("detail")) {
    if (params.get("detail") === "ledger" && report.ledger) {
      return csv(report.ledger.rows.map(({ ref, ...row }) => ({
        ...row, game: SITE + "/data/lookup?record=" + ref + "#record", ...credit,
      })));
    }
    if (params.get("detail") !== "games" || !games.length) return null;
    return csv(games.map(g => ({
      date: g.date, away: g.away, home: g.home, away_score: g.road, home_score: g.host,
      total: g.total, margin: g.margin, game: SITE + "/data/lookup?record=" + g.ref + "#record", ...credit,
    })));
  }
  return csv(days.map(d => ({
    date: d.date, weekday: weekdays[d.weekday], archived_games: d.count, selected_games: d.games.length,
    value: d.value, within_five: d.close, home_wins: d.home, away_wins: d.away, ties: d.ties, points: d.points,
    scoreboard: SITE + d.scoreboard, ...credit,
  })));
}
