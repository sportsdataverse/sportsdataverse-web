import { SITE } from "./metadata.ts";
import { datasets, license } from "./publicData.ts";
import { records, hasScore } from "./publicLookup.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { csv } from "./workspaceQuery.ts";

const releases = datasets.find(d => d.slug === "nba-schedule")!.releases;
const names = new Map(sqlTeams.map(t => [t.name, t.code]));
const games = records.flatMap(g => {
  if (g.kind !== "Game" || !g.date || !hasScore(g.scores)) return [];
  const [away, home] = g.teams, [road, host] = g.scores;
  const visiting = names.get(away), hosting = names.get(home);
  const total = road + host, margin = Math.abs(road - host);
  return [{
    date: g.date, season: g.season, ref: g.ref, away, home, road, host, visiting, hosting,
    total, margin, club: !!visiting && !!hosting,
    winner: road === host ? null : road > host ? away : home,
  }];
});
type Game = typeof games[number];
const byDate = new Map<string, Game[]>();
for (const g of games) {
  const day = byDate.get(g.date) ?? [];
  day.push(g);
  byDate.set(g.date, day);
}
const dates = [...byDate.keys()].sort();

export const slates = releases.map(source => {
  const days = dates.filter(d => byDate.get(d)![0].season === source.year);
  const peak = days.reduce((best, d) => byDate.get(d)!.length > byDate.get(best)!.length ? d : best);
  return { source, days, peak, count: byDate.get(peak)!.length };
});

const filters = {
  "All games": () => true,
  "Club games": (g: Game) => g.club,
  "Within 5": (g: Game) => g.margin <= 5,
  "Home wins": (g: Game) => g.host > g.road,
  "Away wins": (g: Game) => g.road > g.host,
};
const orders = {
  "Closest": (g: Game) => g.margin,
  "Widest": (g: Game) => -g.margin,
  "Highest total": (g: Game) => -g.total,
};
export const gameFilters = Object.keys(filters);
export const gameOrders = Object.keys(orders);
export const exampleDay = "2025-03-14";

type Search = Record<string, string | string[] | undefined>;
export function dailyScores(search: Search | URLSearchParams) {
  const get = (key: string, fallback: string) => {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    return Array.isArray(raw) ? raw.length > 1 ? null : raw[0] ?? fallback : raw ?? fallback;
  };
  const date = get("date", exampleDay), sample = get("sample", gameFilters[0]), order = get("order", gameOrders[0]);
  if (!date || !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0,10) !== date ||
    !sample || !gameFilters.includes(sample) || !order || !gameOrders.includes(order)) return null;
  const peer = get("peer","season");
  if (peer !== "season" && peer !== "size") return null;
  const slate = slates.find(s => s.days[0] <= date && s.days.at(-1)! >= date);
  if (!slate) return null;
  const day = byDate.get(date) ?? [];
  const sort = orders[order as keyof typeof orders];
  const sorted = day.filter(filters[sample as keyof typeof filters]).sort((a,b) =>
    sort(a) - sort(b) || a.away.localeCompare(b.away) || a.home.localeCompare(b.home) || a.ref.localeCompare(b.ref));
  // Rank once per game. All-star squads can appear more than once on a date.
  const rows = sorted.map(g => ({ ...g, rank: sorted.findIndex(o => sort(o) === sort(g)) + 1 }));
  const points = rows.reduce((sum, g) => sum + g.total, 0);
  const home = rows.filter(g => g.host > g.road).length;
  const away = rows.filter(g => g.road > g.host).length;
  const closest = Math.min(...rows.map(g => g.margin));
  const highest = Math.max(...rows.flatMap(g => [g.host, g.road]));
  const leaders = rows.flatMap(g => [
    { team: g.away, points: g.road, ref: g.ref },
    { team: g.home, points: g.host, ref: g.ref },
  ]).filter(t => t.points === highest);
  const query = (patch: Partial<Record<"date" | "sample" | "peer", string>> = {}) =>
    new URLSearchParams({ date, sample, order, ...(peer === "size" && {peer}), ...patch });
  return {
    slate, rows, peer, date, sample, order, query, points, home, away, ties: rows.length - home - away,
    count: day.length, clubs: day.filter(g => g.club).length, leaders,
    finishes: rows.filter(g => g.margin === closest),
    previous: dates.filter(d => d < date).at(-1), next: dates.find(d => d > date),
  };
}

// Compare complete release days (including the selected date). Do not
// treat off days or a date without qualifying games as zero-point games.
export function slateContext(report: NonNullable<ReturnType<typeof dailyScores>>) {
  const { sample, rows, slate, peer, date } = report;
  if (!rows.length) return null;
  const days = slate.days.flatMap(day => {
    const games = byDate.get(day)!.filter(filters[sample as keyof typeof filters]);
    const count = games.length;
    if (!count || (peer === "size" && count !== rows.length)) return [];
    const total = games.reduce((sum,g) => sum+g.total,0);
    const margin = games.reduce((sum,g) => sum+g.margin,0);
    const close = games.filter(g => g.margin <= 5).length;
    return [{date:day,games:count,total,margin,close,points_per_game:total/count,
      margin_per_game:margin/count,close_pct:100*close/count}];
  });
  const scores = days.map(d=>d.points_per_game).sort((a,b)=>b-a);
  const margins = days.map(d=>d.margin_per_game).sort((a,b)=>a-b);
  const ranked = days.map(d=>({
    ...d, score_rank:scores.indexOf(d.points_per_game)+1, close_rank:margins.indexOf(d.margin_per_game)+1,
  }));
  const selected = ranked.find(d=>d.date===date)!;
  const games = days.reduce((sum,d)=>sum+d.games,0);
  const average = days.reduce((sum,d)=>sum+d.total,0)/games;
  return {days:ranked,selected,games,average,
    high:ranked.find(d=>d.score_rank===1)!,
    tight:ranked.find(d=>d.close_rank===1)!,
    nearest:ranked.filter(d=>d.date!==date).sort((a,b)=>
      Math.abs(a.total*selected.games-selected.total*a.games)*b.games -
      Math.abs(b.total*selected.games-selected.total*b.games)*a.games)[0],
  };
}

export function dailyCsv(search: URLSearchParams) {
  const report = dailyScores(search);
  if (!report || search.getAll("detail").length > 1) return null;
  const { rows, slate: { days, source }, date, sample, order, query } = report;
  const credit = { season: source.year, source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license };
  const link = (d: string) => SITE + "/data/scoreboard?" + query({ date: d }) + "#results";
  if (search.has("detail")) {
    if (search.get("detail") === "context") {
      const context = slateContext(report);
      return context ? csv(context.days.map(d=>({
        ...d,sample,comparison:report.peer,selected_date:date,peer_games:context.games,
        peer_average:context.average,report:link(d.date),...credit,
      }))) : null;
    }
    if (search.get("detail") !== "calendar") return null;
    return csv(days.map(d => {
      const played = byDate.get(d)!;
      return {
        date: d, games: played.length, club_games: played.filter(g => g.club).length,
        sample, matching_games: played.filter(filters[sample as keyof typeof filters]).length,
        report: link(d), ...credit,
      };
    }));
  }
  if (!rows.length) return null;
  return csv(rows.map(g => ({
    date, sample, order, rank: g.rank, away: g.away, home: g.home,
    away_score: g.road, home_score: g.host, winner: g.winner, margin: g.margin, total: g.total,
    club_game: g.club, game: SITE + "/data/lookup?record=" + g.ref + "#record", report: link(date), ...credit,
  })));
}
