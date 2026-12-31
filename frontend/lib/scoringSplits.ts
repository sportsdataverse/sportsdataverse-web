import { splitTrend, trendChoices } from "./splitTrends.ts";
import { splitCalendar, calendarSpans, calendarMinimums } from "./splitCalendar.ts";
import { SITE } from "./metadata.ts";
import { matchBy, splitPairs } from "./splitPairs.ts";
import { license } from "./publicData.ts";
import { clubGames, restFilters, restReport, restTotals, type RestSearch } from "./restReport.ts";
import { csv } from "./workspaceQuery.ts";

const limits = new Map([["All games", Infinity], ["Equal counts", Infinity], ["Nearest 5", 5], ["Nearest 10", 10], ["Nearest 20", 20]]);
export const splitFilters = {
  season: restFilters.season, team: restFilters.team, opponent: ["All", ...restFilters.opponent],
  side: ["All", ...restFilters.side], rest: ["All", ...restFilters.rest],
  window: [...limits.keys()],
};
const defaults = { season: "2025", team: "Boston Celtics", opponent: "All", side: "All", rest: "All", window: "All games" };
type Game = NonNullable<ReturnType<typeof restReport>>["rows"][number];

function summarize(rows: Game[]) {
  const record = restTotals(rows);
  const points = rows.reduce((n,g) => n + g.points, 0), allowed = rows.reduce((n,g) => n + g.allowed, 0);
  const mean = (sum: number) => rows.length ? sum / rows.length : null;
  return {
    ...record, first: rows[0]?.date, last: rows.at(-1)?.date, points: mean(points), allowed: mean(allowed),
    rate: mean((record.wins + record.ties / 2) * 100), net: points - allowed,
    close: rows.filter(g => Math.abs(g.margin) <= 5).length,
  };
}

export function scoringSplits(search: RestSearch | URLSearchParams) {
  function read(key: string, fallback: string) {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    if (Array.isArray(raw)) return raw.length > 1 ? null : raw[0] ?? fallback;
    return raw ?? fallback;
  }
  const filters = { ...defaults };
  for (const key of Object.keys(filters) as (keyof typeof filters)[]) {
    const value = read(key, defaults[key]);
    if (!value || !splitFilters[key].includes(value)) return null;
    filters[key] = value;
  }
  const { season, team, opponent, side, rest, window } = filters;
  // Underlying rest still comes from the full season before opponent,
  // side, or period filters can remove games.
  const report = restReport({ team, season, side: side === "All" ? "" : side,
    opponent: opponent === "All" ? "" : opponent, rest: rest === "All" ? "" : rest });
  if (!report) return null;
  const schedule = clubGames.filter(g => g.season === report.source.year);
  const first = schedule[0]?.date, last = schedule.at(-1)?.date;
  const raw = read("pivot", "");
  const pivot = raw === "" ? season + "-01-01" : raw;
  if (!first || !last || !pivot || !/^\d{4}-\d\d-\d\d$/.test(pivot) ||
      pivot < first || pivot > last || !Number.isFinite(Date.parse(pivot)) ||
      new Date(pivot).toISOString().slice(0,10) !== pivot) return null;
  const earlier = report.rows.filter(g => g.date < pivot);
  const later = report.rows.filter(g => g.date >= pivot);
  const pairCount = Math.min(earlier.length, later.length, limits.get(window)!);
  const all = window === "All games";
  const left = all ? earlier : earlier.slice(earlier.length - pairCount);
  const right = all ? later : later.slice(0, pairCount);
  const before = summarize(left), after = summarize(right);
  const included = [...left, ...right];
  const groups = (labels: string[], match: (g: Game) => string) => labels.map(label => ({
    label, ...summarize(included.filter(g => match(g) === label)),
  }));
  const months = groups([...new Set(included.map(g => g.date.slice(0,7)))], g => g.date.slice(0,7));
  const venues = groups(restFilters.side, g => g.side);
  const basis = read("basis","Opponent");
  if (!basis || !matchBy.includes(basis)) return null;
  const metric = read("metric","Margin"), span = read("span","14"), minimum = read("minimum","3");
  if (!metric || !trendChoices.includes(metric) || !span || !calendarSpans.includes(span)
    || !minimum || !calendarMinimums.includes(minimum)) return null;
  const settings = { metric, span, minimum };
  const periods = [left,right].map((games,i)=>{
    const trend = splitTrend(games, metric);
    return { period:i ? "From" : "Before", trend,
      calendar:splitCalendar(trend.rows,+span,+minimum,trend.direction) };
  });
  const query = (extra: Record<string,string> = {}) => new URLSearchParams({
    ...filters, ...settings, pivot, ...(basis!=="Opponent" && {basis}), ...extra,
  });
  return {
    source: report.source, total: report.total, first, last, pivot, filters, query, before, after, months, venues,
    left, right, included, availableBefore: earlier.length, availableAfter: later.length,
    settings, periods, matched: splitPairs(left,right,basis),
  };
}

export function splitsCsv(search: URLSearchParams) {
  const report = scoringSplits(search);
  if (!report?.included.length || search.getAll("detail").length > 1) return null;
  const { source, pivot, filters, included, before, after, months, venues, query } = report;
  const common = { ...filters, pivot };
  const credit = { source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license };
  if (search.has("detail")) {
    const basis = { ...common, ...report.settings, report:SITE+"/data/splits?"+query()+"#trends", ...credit };
    if (search.get("detail") === "trends") {
      return csv(report.periods.flatMap(({period,trend})=>trend.rows.map(g=>({
        ...basis, period, ...trend.summary, game_date:g.date, played_against:g.opponent, value:g.value,
        game:SITE+"/data/lookup?record="+g.ref+"#record",
      }))));
    }
    if (search.get("detail") === "calendar") {
      return csv(report.periods.flatMap(({period,trend,calendar})=>calendar.windows.map(w=>({
        ...basis, period, favorable:trend.summary.favorable, ...w, peak_endpoint:calendar.peak?.end===w.end,
      }))));
    }
    if (search.get("detail") === "pairs") {
      const { matched }=report;
      if (!matched.pairs.length) return null;
      return csv(matched.pairs.map(({prior,game,change,scoring,prevention})=>({
        ...common, basis:matched.basis, before_date:prior.date, before_opponent:prior.opponent,
        before_designation:prior.side, before_rest:prior.rest, before_margin:prior.margin,
        from_date:game.date, from_opponent:game.opponent, from_designation:game.side, from_rest:game.rest,
        from_margin:game.margin, scoring_change:scoring, reduction_in_points_allowed:prevention, margin_change:change,
        before_record:SITE+"/data/lookup?record="+prior.ref+"#record",
        from_record:SITE+"/data/lookup?record="+game.ref+"#record",
        report:SITE+"/data/splits?"+query()+"#pairs", ...credit,
      })));
    }
    if (search.get("detail") !== "games") return null;
    return csv(included.map(g => ({
      ...common, period: g.date < pivot ? "Before" : "From", date: g.date, played_against: g.opponent,
      designation: g.side, days_off: g.daysOff, scored: g.points, allowed: g.allowed, margin: g.margin,
      game: SITE + "/data/lookup?record=" + g.ref + "#record", ...credit,
    })));
  }
  return csv([
    { group: "Period", label: "Before", ...before }, { group: "Period", label: "From", ...after },
    ...months.map(r => ({ group: "Month", ...r })), ...venues.map(r => ({ group: "Designation", ...r })),
  ].map(r => ({
    ...common, group: r.group, label: r.label, first: r.first, last: r.last, games: r.games, wins: r.wins,
    losses: r.losses, ties: r.ties, win_pct: r.rate, scored_per_game: r.points, allowed_per_game: r.allowed,
    mean_margin: r.mean, net_points: r.games ? r.net : null, within_five: r.close,
    report: SITE + "/data/splits?" + query(), ...credit,
  })));
}
