import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { leagueSample, tally, years, type Line } from "./standings.ts";
import { csv } from "./workspaceQuery.ts";

export const sides = ["All", "Home", "Away"];
export const windows = ["All", "3", "5", "10"];
export type SeriesSearch = Record<string, string | string[] | undefined>;

const seasons = years.map(y => leagueSample(y, "All", "")!).sort((a,b) => a.source.year - b.source.year);
export const start = seasons[0].first, end = seasons.at(-1)!.end;

function valid(date: string | null): date is string {
  return !!date && /^\d{4}-\d\d-\d\d$/.test(date) && date >= start && date <= end &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
}

// Count consecutive wins only within the displayed sample. Ties break runs.
function timeline(games: Line[]) {
  let wins = 0, losses = 0, net = 0, run = 0;
  return games.map((g, i) => {
    const margin = g.scored - g.allowed;
    if (margin > 0) wins++;
    if (margin < 0) losses++;
    net += margin;
    run = margin > 0 ? Math.max(run, 0) + 1 : margin < 0 ? Math.min(run, 0) - 1 : 0;
    return { ...g, margin, net, wins, losses, ties: i + 1 - wins - losses, run };
  });
}

export function teamSeries(search: SeriesSearch | URLSearchParams) {
  const read = (key: string, fallback: string) => {
    const v = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    if (Array.isArray(v)) return v.length > 1 ? null : v[0] ?? fallback;
    return v ?? fallback;
  };
  const team = read("team", "BOS"), other = read("other", "NY");
  const first = sqlTeams.find(t => t.code === team);
  const second = sqlTeams.find(t => t.code === other);
  const side = read("side", "All"), last = read("last", "All");
  const from = read("from", start), through = read("through", end);
  if (!first || !second || first === second || !side || !sides.includes(side) || !last || !windows.includes(last)
      || !valid(from) || !valid(through) || from > through) return null;

  const meetings = seasons.flatMap(s => s.games.filter(g => g.code === first.code && g.opponent === second.code));
  const eligible = meetings.filter(g => from <= g.date && g.date <= through && (side === "All" || g.side === side));
  const rows = timeline(last === "All" ? eligible : eligible.slice(-Number(last)));
  const bySeason = seasons.filter(s => s.end >= from && s.first <= through).map(s => ({
    source: s.source, from: s.first < from ? from : s.first, through: s.end > through ? through : s.end,
    ...tally(rows.filter(g => g.season === s.source.year)),
  }));
  const filters = { team: first.code, other: second.code, from, through, side, last };
  const query = (patch: Record<string,string> = {}) => new URLSearchParams({ ...filters, ...patch });
  const swap = query({ team: second.code, other: first.code, side: side === "Home" ? "Away" : side === "Away" ? "Home" : "All" });
  return {
    first, second, filters, query, swap, bySeason, rows, total: tally(rows), available: eligible.length,
    archive: meetings.length, home: tally(rows.filter(g => g.side === "Home")), away: tally(rows.filter(g => g.side === "Away")),
    close: tally(rows.filter(g => Math.abs(g.margin) <= 5)),
    longest: Math.max(0,...rows.map(g => g.run)), against: Math.max(0,...rows.map(g => -g.run)),
  };
}

type Checkpoint = { wins:number; losses:number; net:number };
export function seriesLeads(rows: Checkpoint[], team:string, other:string) {
  let lastWins = 0, lastNet = 0, peak = 0, low = 0;
  const leader = (v:number)=>v>0 ? team : v<0 ? other : "Even";
  const points = rows.map(({wins,losses,net},i)=>{
    const edge = wins-losses;
    const win_switch = lastWins*edge < 0;
    const net_switch = lastNet*net < 0;
    if (edge) lastWins = edge;
    if (net) lastNet = net;
    peak = Math.max(peak,net);
    low = Math.min(low,net);
    return { meeting:i+1, edge, net, ahead_by_record:leader(edge), ahead_by_points:leader(net),
      win_switch, net_switch, opposite:edge*net < 0, off_peak:peak-net, above_low:net-low };
  });
  const largest = (key:"off_peak"|"above_low")=>points.reduce<typeof points[number]|null>((best,p)=>
    p[key]>(best?.[key] ?? 0) ? p : best,null);
  return { points, drawdown:largest("off_peak"), recovery:largest("above_low"),
    opposite:points.filter(p=>p.opposite).length, even:points.filter(p=>p.edge===0).length,
    byWins:points.filter(p=>p.win_switch).length, byPoints:points.filter(p=>p.net_switch).length };
}

export function seriesCsv(params: URLSearchParams) {
  const report = teamSeries(params);
  if (!report?.rows.length || params.getAll("detail").length > 1) return null;
  const { rows, filters, query, bySeason } = report;
  const credit = (year: number) => {
    const { source } = bySeason.find(s => s.source.year === year)!;
    return { report: SITE + "/data/series?" + query(), source: source.url, sha256: source.sha256,
      attribution: "ESPN via SportsDataverse", license };
  };
  if (!params.has("detail")) return csv(rows.map(g => ({
    ...filters, season: g.season, date: g.date, designation: g.side, scored: g.scored, allowed: g.allowed,
    margin: g.margin, running_wins: g.wins, running_losses: g.losses, running_ties: g.ties, running_net: g.net,
    run_winner: g.run ? (g.run > 0 ? g.code : g.opponent) : null, run_length: Math.abs(g.run),
    record: SITE + "/data/lookup?record=" + g.ref + "#record", ...credit(g.season),
  })));
  if (params.get("detail") === "leads") {
    const {points}=seriesLeads(rows,filters.team,filters.other);
    return csv(rows.map((g,i)=>({
      ...filters, date:g.date, season:g.season, ...points[i],
      record:SITE+"/data/lookup?record="+g.ref+"#record", ...credit(g.season),
    })));
  }
  if (params.get("detail") !== "seasons") return null;
  return csv(bySeason.map(s => ({
    ...filters, season: s.source.year, games: s.count, wins: s.wins, losses: s.losses, ties: s.ties,
    points_for: s.scored, points_against: s.allowed, mean_margin: s.margin, ...credit(s.source.year),
  })));
}
